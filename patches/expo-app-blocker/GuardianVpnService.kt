package expo.modules.appblocker

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import android.provider.Settings
import android.util.Log
import androidx.core.app.NotificationCompat
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.nio.ByteBuffer
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class GuardianVpnService : VpnService() {
  companion object {
    private const val TAG = "GuardianVpnService"
    private const val NOTIFICATION_ID = 9901
    private const val CHANNEL_ID = "guardian_vpn_channel"
    const val ACTION_START = "expo.modules.appblocker.START_GUARDIAN_VPN"
    const val ACTION_STOP = "expo.modules.appblocker.STOP_GUARDIAN_VPN"

    // Default: AdGuard DNS Family Protection (Blocks adult, SafeSearch, YouTube Restricted, ads/trackers)
    private const val UPSTREAM_DNS_PORT = 53

    @Volatile
    var isRunning: Boolean = false
      private set

    @Volatile
    var instance: GuardianVpnService? = null
      private set

    fun start(context: Context) {
      val intent = Intent(context, GuardianVpnService::class.java).apply {
        action = ACTION_START
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
    }

    fun stop(context: Context) {
      val intent = Intent(context, GuardianVpnService::class.java).apply {
        action = ACTION_STOP
      }
      context.startService(intent)
    }
  }

  private var vpnInterface: ParcelFileDescriptor? = null
  private val isWorking = AtomicBoolean(false)
  private var workerThread: Thread? = null
  private var forwardExecutor: ExecutorService? = null
  private var upstreamSocket: DatagramSocket? = null
  @Volatile
  private var lastBlockedDomain: String = ""
  @Volatile
  private var lastBlockedAtMs: Long = 0L

  override fun onCreate() {
    super.onCreate()
    instance = this
    GuardianDomainStore.init(this)
    createNotificationChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_STOP -> {
        stopGuardian()
        return START_NOT_STICKY
      }
      ACTION_START, null -> {
        startGuardian()
      }
    }
    return START_STICKY
  }

  private fun startGuardian() {
    if (isRunning) return

    startForeground(NOTIFICATION_ID, buildNotification())
    try {
      val builder = Builder()
        .setSession("NeuroNinja Safe Internet Guardian")
        .addAddress("10.111.222.2", 30)
        .addDnsServer("10.111.222.1")
        .addRoute("10.111.222.1", 32)
        .setMtu(1500)
        .setBlocking(true)

      val pfd = builder.establish()
      if (pfd == null) {
        Log.e(TAG, "Failed to establish VpnService interface")
        stopSelf()
        return
      }

      vpnInterface = pfd
      isRunning = true
      isWorking.set(true)
      forwardExecutor = Executors.newFixedThreadPool(4)

      // Initialize protected upstream socket that bypasses the VPN tunnel
      upstreamSocket = DatagramSocket().apply {
        soTimeout = 4000
        protect(this)
      }

      workerThread = Thread({ runDnsLoop(pfd) }, "GuardianVpnWorker").apply {
        start()
      }

      Log.i(TAG, "Safe Internet Guardian VPN active and protecting device")
    } catch (e: Exception) {
      Log.e(TAG, "Error starting Guardian VPN service", e)
      stopSelf()
    }
  }

  private fun runDnsLoop(pfd: ParcelFileDescriptor) {
    val inputStream = FileInputStream(pfd.fileDescriptor)
    val outputStream = FileOutputStream(pfd.fileDescriptor)
    val packetBuffer = ByteArray(32767)

    while (isWorking.get()) {
      try {
        val length = inputStream.read(packetBuffer)
        if (length <= 0) continue

        // Check if IPv4 (version 4 is high nibble of first byte)
        val ipVersion = (packetBuffer[0].toInt() and 0xF0) shr 4
        if (ipVersion != 4) continue // Only IPv4 UDP DNS handled in MVP

        val headerLength = (packetBuffer[0].toInt() and 0x0F) * 4
        val protocol = packetBuffer[9].toInt() and 0xFF

        // Protocol 17 = UDP
        if (protocol != 17 || length < headerLength + 8) continue

        val srcIp = ByteArray(4).also { System.arraycopy(packetBuffer, 12, it, 0, 4) }
        val dstIp = ByteArray(4).also { System.arraycopy(packetBuffer, 16, it, 0, 4) }

        val srcPort = ((packetBuffer[headerLength].toInt() and 0xFF) shl 8) or
          (packetBuffer[headerLength + 1].toInt() and 0xFF)
        val dstPort = ((packetBuffer[headerLength + 2].toInt() and 0xFF) shl 8) or
          (packetBuffer[headerLength + 3].toInt() and 0xFF)

        // DNS is port 53
        if (dstPort != 53) continue

        val dnsOffset = headerLength + 8
        val dnsLength = length - dnsOffset
        if (dnsLength < 12) continue

        val dnsPayload = ByteArray(dnsLength)
        System.arraycopy(packetBuffer, dnsOffset, dnsPayload, 0, dnsLength)

        val query = DnsPacket.parseQuery(ByteBuffer.wrap(dnsPayload), dnsLength)
        if (query == null) continue

        val decision = GuardianDomainStore.evaluateDomain(this, query.domain)

        if (decision.isBlocked) {
          Log.i(TAG, "🛡️ GUARDIAN BLOCKED: ${query.domain} (${decision.category})")
          val blockedDnsResponse = DnsPacket.buildBlockedResponse(dnsPayload, dnsLength, query, asNxDomain = false)
          if (blockedDnsResponse != null) {
            val responseIpPacket = buildIpUdpPacket(dstIp, srcIp, dstPort, srcPort, blockedDnsResponse)
            synchronized(outputStream) {
              outputStream.write(responseIpPacket)
            }
            updateNotification()
            val catName = decision.category.toString()
            if (catName != "ADS_TRACKERS") {
              launchSafeBlockedUi(query.domain, catName)
            }
          }
        } else {
          // Asynchronously forward to Cloudflare Family Upstream via protected socket
          forwardExecutor?.submit {
            forwardToUpstreamAndReply(dnsPayload, outputStream, dstIp, srcIp, dstPort, srcPort)
          }
        }
      } catch (e: Exception) {
        if (!isWorking.get()) break
        Log.w(TAG, "DNS loop packet processing error: ${e.message}")
      }
    }
  }

  private fun forwardToUpstreamAndReply(
    dnsQueryPayload: ByteArray,
    outputStream: FileOutputStream,
    virtualServerIp: ByteArray,
    clientIp: ByteArray,
    serverPort: Int,
    clientPort: Int
  ) {
    val (primaryIp, secondaryIp, _) = GuardianDomainStore.getUpstreamDns(this)
    val candidates = listOf(primaryIp, secondaryIp).distinct().filter { it.isNotBlank() }

    for (upstreamIp in candidates) {
      var tempSocket: DatagramSocket? = null
      try {
        tempSocket = DatagramSocket().apply {
          soTimeout = 2500
          protect(this)
        }
        val upstreamAddr = InetAddress.getByName(upstreamIp)
        tempSocket.connect(upstreamAddr, UPSTREAM_DNS_PORT)
        val queryPacket = DatagramPacket(dnsQueryPayload, dnsQueryPayload.size, upstreamAddr, UPSTREAM_DNS_PORT)
        tempSocket.send(queryPacket)

        val responseBuf = ByteArray(2048)
        val responsePacket = DatagramPacket(responseBuf, responseBuf.size)
        tempSocket.receive(responsePacket)

        if (responsePacket.length < 12 || dnsQueryPayload.size < 2 ||
          responseBuf[0] != dnsQueryPayload[0] || responseBuf[1] != dnsQueryPayload[1]
        ) {
          continue
        }

        val responseDnsPayload = ByteArray(responsePacket.length)
        System.arraycopy(responseBuf, 0, responseDnsPayload, 0, responsePacket.length)

        val responseIpPacket = buildIpUdpPacket(virtualServerIp, clientIp, serverPort, clientPort, responseDnsPayload)
        synchronized(outputStream) {
          outputStream.write(responseIpPacket)
        }
        return
      } catch (_: Exception) {
        // Try fallback secondary DNS if primary fails/times out
      } finally {
        try { tempSocket?.close() } catch (_: Exception) {}
      }
    }
  }

  /**
   * Constructs a raw IPv4/UDP packet encapsulating the DNS payload.
   */
  private fun buildIpUdpPacket(
    srcIp: ByteArray,
    dstIp: ByteArray,
    srcPort: Int,
    dstPort: Int,
    payload: ByteArray
  ): ByteArray {
    val ipHeaderLen = 20
    val udpHeaderLen = 8
    val totalLen = ipHeaderLen + udpHeaderLen + payload.size
    val packet = ByteArray(totalLen)
    val buf = ByteBuffer.wrap(packet)

    // IPv4 Header
    buf.put(0x45.toByte()) // Version 4, IHL 5
    buf.put(0x00.toByte()) // DSCP / ECN
    buf.putShort(totalLen.toShort()) // Total length
    buf.putShort((Math.random() * 65535).toInt().toShort()) // Identification
    buf.putShort(0x4000.toShort()) // Flags: Don't Fragment
    buf.put(64.toByte()) // TTL
    buf.put(17.toByte()) // Protocol: UDP (17)
    buf.putShort(0.toShort()) // Checksum (calculated below)
    buf.put(srcIp) // Source IP
    buf.put(dstIp) // Destination IP

    // Calculate IPv4 Header Checksum
    val ipChecksum = calculateChecksum(packet, 0, ipHeaderLen)
    buf.putShort(10, ipChecksum.toShort())

    // UDP Header
    buf.position(ipHeaderLen)
    buf.putShort(srcPort.toShort())
    buf.putShort(dstPort.toShort())
    buf.putShort((udpHeaderLen + payload.size).toShort())
    buf.putShort(0.toShort()) // UDP Checksum optional in IPv4

    // Payload
    buf.put(payload)

    return packet
  }

  private fun calculateChecksum(data: ByteArray, offset: Int, length: Int): Int {
    var sum = 0
    var i = offset
    while (i < offset + length - 1) {
      val word = ((data[i].toInt() and 0xFF) shl 8) or (data[i + 1].toInt() and 0xFF)
      sum += word
      i += 2
    }
    if (i < offset + length) {
      sum += (data[i].toInt() and 0xFF) shl 8
    }
    while ((sum shr 16) > 0) {
      sum = (sum and 0xFFFF) + (sum shr 16)
    }
    return (sum.inv()) and 0xFFFF
  }

  private fun launchSafeBlockedUi(domain: String, category: String) {
    val now = System.currentTimeMillis()
    if (domain == lastBlockedDomain && now - lastBlockedAtMs < 4000L) {
      return
    }
    lastBlockedDomain = domain
    lastBlockedAtMs = now

    try {
      val uri = Uri.parse(
        "neuroninja://safe-blocked?domain=${Uri.encode(domain)}&category=${Uri.encode(category)}"
      )
      val intent = Intent(Intent.ACTION_VIEW, uri).apply {
        setPackage(packageName)
        addFlags(
          Intent.FLAG_ACTIVITY_NEW_TASK or
            Intent.FLAG_ACTIVITY_SINGLE_TOP or
            Intent.FLAG_ACTIVITY_CLEAR_TOP
        )
      }
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || Settings.canDrawOverlays(this)) {
        startActivity(intent)
      } else {
        val pi = PendingIntent.getActivity(
          this,
          9902,
          intent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val alert = NotificationCompat.Builder(this, CHANNEL_ID)
          .setContentTitle("Safe Internet Blocked $domain")
          .setContentText("Category: $category • Tap to open Dojo or request access")
          .setSmallIcon(android.R.drawable.ic_lock_lock)
          .setPriority(NotificationCompat.PRIORITY_HIGH)
          .setFullScreenIntent(pi, true)
          .setContentIntent(pi)
          .setAutoCancel(true)
          .build()
        val nm = getSystemService(NotificationManager::class.java)
        nm?.notify(9902, alert)
      }
    } catch (e: Exception) {
      Log.w(TAG, "Failed to launch safe-blocked UI: ${e.message}")
    }
  }

  private fun stopGuardian() {
    isWorking.set(false)
    isRunning = false
    try {
      workerThread?.interrupt()
      forwardExecutor?.shutdownNow()
      upstreamSocket?.close()
      vpnInterface?.close()
    } catch (_: Exception) {}

    vpnInterface = null
    upstreamSocket = null
    stopForeground(true)
    stopSelf()
    Log.i(TAG, "Safe Internet Guardian VPN stopped")
  }

  override fun onDestroy() {
    super.onDestroy()
    stopGuardian()
    instance = null
  }

  override fun onRevoke() {
    super.onRevoke()
    Log.w(TAG, "Safe Internet Guardian VPN revoked by OS or user")
    stopGuardian()
  }

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(
        CHANNEL_ID,
        "Safe Internet Guardian Active Shield",
        NotificationManager.IMPORTANCE_LOW
      ).apply {
        description = "Monitors and filters adult material, graphic violence, and malicious sites."
        setShowBadge(false)
      }
      val manager = getSystemService(NotificationManager::class.java)
      manager?.createNotificationChannel(channel)
    }
  }

  private fun buildNotification(): Notification {
    val intent = packageManager.getLaunchIntentForPackage(packageName)
    val pendingIntent = PendingIntent.getActivity(
      this, 0, intent,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )

    val threats = GuardianDomainStore.threatsBlocked.get()
    val ads = GuardianDomainStore.adsBlocked.get()
    val contentText = if (threats > 0 || ads > 0) {
      "$threats threats blocked • $ads ads shielded"
    } else {
      "Active protection against adult & malicious sites"
    }

    val builder = NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle("Safe Internet Guardian: Shield Active")
      .setContentText(contentText)
      .setSmallIcon(NotificationBrandHelper.getSmallIconRes(this))
      .setColor(android.graphics.Color.parseColor("#00E699"))
      .setContentIntent(pendingIntent)
      .setOngoing(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)

    NotificationBrandHelper.getLargeLogoBitmap(this)?.let { builder.setLargeIcon(it) }
    return builder.build()
  }

  private fun updateNotification() {
    val manager = getSystemService(NotificationManager::class.java)
    try {
      manager?.notify(NOTIFICATION_ID, buildNotification())
    } catch (_: Exception) {}
  }
}
