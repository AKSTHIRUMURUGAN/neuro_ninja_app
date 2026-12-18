package expo.modules.appblocker

import java.nio.ByteBuffer
import java.nio.charset.StandardCharsets

/**
 * High-performance, allocation-minimal RFC 1035 DNS Packet Parser and Synthesizer.
 * Safely parses raw incoming UDP DNS packets and generates synthetic blocked responses.
 */
object DnsPacket {
  const val TYPE_A = 1
  const val TYPE_NS = 2
  const val TYPE_CNAME = 5
  const val TYPE_SOA = 6
  const val TYPE_PTR = 12
  const val TYPE_MX = 15
  const val TYPE_TXT = 16
  const val TYPE_AAAA = 28
  const val TYPE_ANY = 255

  data class DnsQuery(
    val id: Int,
    val domain: String,
    val qType: Int,
    val qClass: Int
  )

  /**
   * Safely parses an incoming DNS query packet buffer.
   * Returns null if the packet is malformed or not a standard query.
   */
  fun parseQuery(buffer: ByteBuffer, length: Int): DnsQuery? {
    if (length < 12) return null

    val startPos = buffer.position()
    try {
      val id = buffer.short.toInt() and 0xFFFF
      val flags = buffer.short.toInt() and 0xFFFF

      val isResponse = (flags and 0x8000) != 0
      val opCode = (flags and 0x7800) shr 11
      if (isResponse || opCode != 0) {
        return null // Ignore responses or non-standard queries
      }

      val qdCount = buffer.short.toInt() and 0xFFFF
      if (qdCount < 1) return null

      // Skip ANCOUNT, NSCOUNT, ARCOUNT
      buffer.position(buffer.position() + 6)

      val domainBuilder = StringBuilder()
      var jumped = false
      var jumpOffset = -1
      var jumps = 0
      val visitedOffsets = HashSet<Int>()

      while (buffer.hasRemaining()) {
        val labelPos = buffer.position()
        val len = buffer.get().toInt() and 0xFF
        if (len == 0) break

        if ((len and 0xC0) == 0xC0) {
          if (!buffer.hasRemaining()) return null
          val b2 = buffer.get().toInt() and 0xFF
          val offset = ((len and 0x3F) shl 8) or b2
          val targetPos = startPos + offset
          if (targetPos < startPos || targetPos >= buffer.limit()) return null
          if (!visitedOffsets.add(labelPos) || ++jumps > 16) return null
          if (!jumped) {
            jumpOffset = buffer.position()
            jumped = true
          }
          buffer.position(targetPos)
          continue
        }

        // Reject reserved/extended DNS label types (0x40, 0x80)
        if ((len and 0xC0) != 0) return null
        if (len > buffer.remaining()) return null

        val labelBytes = ByteArray(len)
        buffer.get(labelBytes)
        val label = String(labelBytes, StandardCharsets.UTF_8).lowercase()

        if (domainBuilder.isNotEmpty()) {
          domainBuilder.append(".")
        }
        domainBuilder.append(label)
      }

      if (jumped && jumpOffset > 0) {
        buffer.position(jumpOffset)
      }

      if (buffer.remaining() < 4) return null
      val qType = buffer.short.toInt() and 0xFFFF
      val qClass = buffer.short.toInt() and 0xFFFF

      val domain = domainBuilder.toString().trim()
      if (domain.isBlank()) return null

      return DnsQuery(id, domain, qType, qClass)
    } catch (_: Exception) {
      return null
    }
  }

  /**
   * Builds a synthetic DNS response blocking the requested domain.
   * If [asNxDomain] is true, returns RCODE 3 (Name Error).
   * Otherwise returns RCODE 0 with A record 0.0.0.0 or AAAA record ::
   */
  fun buildBlockedResponse(
    queryPacket: ByteArray,
    queryLength: Int,
    query: DnsQuery,
    asNxDomain: Boolean = false
  ): ByteArray? {
    if (queryLength < 12) return null

    try {
      val response = ByteArray(queryLength + 16)
      System.arraycopy(queryPacket, 0, response, 0, queryLength)

      val buf = ByteBuffer.wrap(response)
      // Transaction ID stays query ID
      buf.putShort(0, query.id.toShort())

      // Flags: QR=1 (response), Opcode=0, AA=1 (Authoritative), RA=1
      val rcode = if (asNxDomain) 3 else 0
      val flags = 0x8180 or (rcode and 0x0F)
      buf.putShort(2, flags.toShort())

      // QDCOUNT = 1
      buf.putShort(4, 1.toShort())

      if (asNxDomain || query.qType !in listOf(TYPE_A, TYPE_AAAA)) {
        // ANCOUNT = 0
        buf.putShort(6, 0.toShort())
        buf.putShort(8, 0.toShort()) // NSCOUNT = 0
        buf.putShort(10, 0.toShort()) // ARCOUNT = 0
        return response.copyOf(queryLength)
      }

      // ANCOUNT = 1
      buf.putShort(6, 1.toShort())
      buf.putShort(8, 0.toShort())
      buf.putShort(10, 0.toShort())

      // Append Answer Record at end of question
      buf.position(queryLength)

      // Pointer to domain name in question section (offset 12)
      buf.putShort(0xC00C.toShort())

      if (query.qType == TYPE_A) {
        buf.putShort(TYPE_A.toShort()) // Type A
        buf.putShort(1.toShort()) // Class IN
        buf.putInt(300) // TTL: 300 seconds (5 mins)
        buf.putShort(4.toShort()) // RDLENGTH = 4 bytes
        buf.put(byteArrayOf(0, 0, 0, 0)) // 0.0.0.0
        return response.copyOf(queryLength + 16)
      } else {
        // TYPE_AAAA
        val aaaaResponse = ByteArray(queryLength + 28)
        System.arraycopy(response, 0, aaaaResponse, 0, queryLength)
        val aaaaBuf = ByteBuffer.wrap(aaaaResponse)
        aaaaBuf.position(queryLength)
        aaaaBuf.putShort(0xC00C.toShort())
        aaaaBuf.putShort(TYPE_AAAA.toShort())
        aaaaBuf.putShort(1.toShort())
        aaaaBuf.putInt(300)
        aaaaBuf.putShort(16.toShort())
        aaaaBuf.put(ByteArray(16)) // :: (unspecified IPv6)
        return aaaaResponse
      }
    } catch (_: Exception) {
      return null
    }
  }
}
