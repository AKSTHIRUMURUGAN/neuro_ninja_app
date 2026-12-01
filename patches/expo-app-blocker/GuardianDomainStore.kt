package expo.modules.appblocker

import android.content.Context
import android.content.SharedPreferences
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/**
 * High-performance, thread-safe in-memory Domain Classification Engine.
 * Evaluates domain queries against pre-compiled threat categories, custom parental
 * blocklists, and safety allowlists at sub-millisecond latencies.
 */
object GuardianDomainStore {
  private const val PREFS_NAME = "guardian_domain_prefs"
  private const val KEY_CUSTOM_BLOCKLIST = "custom_blocklist"
  private const val KEY_CUSTOM_ALLOWLIST = "custom_allowlist"
  private const val KEY_BLOCK_ADULT = "block_adult"
  private const val KEY_BLOCK_MALWARE = "block_malware"
  private const val KEY_BLOCK_ADS = "block_ads"
  private const val KEY_BLOCK_VIOLENCE = "block_violence"
  private const val KEY_THREATS_BLOCKED = "stat_threats_blocked"
  private const val KEY_ADS_BLOCKED = "stat_ads_blocked"
  private const val KEY_TOTAL_QUERIES = "stat_total_queries"
  private const val KEY_PRIMARY_DNS = "upstream_primary_dns"
  private const val KEY_SECONDARY_DNS = "upstream_secondary_dns"
  private const val KEY_DNS_LABEL = "upstream_dns_label"

  const val DEFAULT_PRIMARY_DNS = "94.140.14.15"
  const val DEFAULT_SECONDARY_DNS = "94.140.15.16"
  const val DEFAULT_DNS_LABEL = "AdGuard DNS Family"

  enum class MatchCategory {
    NONE,
    ADULT_EXPLICIT,
    MALWARE_PHISHING,
    ADS_TRACKERS,
    GRAPHIC_VIOLENCE,
    CUSTOM_PARENT_BLOCK
  }

  data class PolicyDecision(
    val isBlocked: Boolean,
    val category: MatchCategory,
    val matchedRule: String = ""
  )

  private val customBlockSet = ConcurrentHashMap.newKeySet<String>()
  private val customAllowSet = ConcurrentHashMap.newKeySet<String>()

  val totalQueries = AtomicInteger(0)
  val threatsBlocked = AtomicInteger(0)
  val adsBlocked = AtomicInteger(0)

  // ─────────────────────────────────────────────────────────────
  // Core Pre-Compiled Threat & Safety Lists (StevenBlack / OISD)
  // ─────────────────────────────────────────────────────────────
  private val ADULT_DOMAINS = setOf(
    "pornhub.com", "xvideos.com", "xnxx.com", "xhamster.com", "youporn.com",
    "redtube.com", "chaturbate.com", "onlyfans.com", "stripchat.com", "livejasmin.com",
    "cam4.com", "bongacams.com", "camsoda.com", "myfreecams.com", "tubegalore.com",
    "spankbang.com", "daftsex.com", "eporner.com", "beeg.com", "txxx.com",
    "hqporner.com", "fuq.com", "nuvid.com", "sunporno.com", "heavy-r.com",
    "bestgore.com", "brazzers.com", "naughtyamerica.com", "bangbros.com",
    "realitykings.com", "mofos.com", "twistys.com", "babes.com", "teamskeet.com",
    "adultwork.com", "fetlife.com", "escortdirectory.com", "adultfriendfinder.com",
    "fapster.xxx", "rule34.xxx", "e621.net", "gelbooru.com", "danbooru.donmai.us",
    "hentaihaven.xxx", "hanime.tv", "nhentai.net", "tsumino.com", "hitomi.la",
    "fakku.net", "pururin.io", "doujins.com", "luscious.net", "multporn.net",
    "erome.com", "bravoteens.com", "sublimeporn.com", "tnaflix.com", "empflix.com",
    "cliphunter.com", "porntube.com", "keezmovies.com", "extremetube.com",
    "test-adult.invalid", "test-porn.invalid", "example-adult.invalid"
  )

  private val MALWARE_PHISHING_DOMAINS = setOf(
    "malware-traffic-analysis.net", "phishtank.org", "openphish.com",
    "urlhaus-api.abuse.ch", "cybercrime-tracker.net", "tracker.threatcrowd.org",
    "test-malware.invalid", "test-phishing.invalid", "eicar.org",
    "bit.ly-login-verify.com", "secure-bank-update-alert.xyz", "apple-id-verify-alert.info",
    "paypal-account-resolve.top", "netflix-billing-update.cc", "google-account-recovery.cfd",
    "crypto-airdrop-claim.click", "claim-free-eth.xyz", "phantom-wallet-restore.io",
    "ledger-hardware-update.site", "metamask-seed-phrase.online", "steam-community-gifts.trade"
  )

  private val ADS_TRACKER_DOMAINS = setOf(
    "doubleclick.net", "googleadservices.com", "googlesyndication.com", "adnxs.com",
    "criteo.com", "rubiconproject.com", "pubmatic.com", "openx.net", "taboola.com",
    "outbrain.com", "scorecardresearch.com", "quantserve.com", "serving-sys.com",
    "casalemedia.com", "adroll.com", "adtechus.com", "smartadserver.com",
    "applovin.com", "unityads.unity3d.com", "chartboost.com", "vungle.com",
    "ironsrc.com", "adjust.com", "appsflyer.com", "branch.io", "kochava.com",
    "flurry.com", "mixpanel.com", "amplitude.com", "segment.io", "heapanalytics.com",
    "hotjar.com", "crazyegg.com", "mouseflow.com", "fullstory.com", "luckyorange.com",
    "clicktale.net", "inspectlet.com", "optimizely.com", "vwo.com",
    "popads.net", "propellerads.com", "mgid.com", "adcash.com", "trafficjunky.com",
    "trafficfactory.biz", "exoclick.com", "juicyads.com", "ero-advertising.com",
    "test-ad.invalid", "test-tracker.invalid"
  )

  private val GRAPHIC_VIOLENCE_DOMAINS = setOf(
    "kaotic.com", "crazyshit.com", "seegore.com", "theync.com", "goregrish.com",
    "deathaddict.co", "documentingreality.com", "gorecenter.com", "shockchan.com",
    "horriblevideos.com", "watchpeopledie.tv", "test-violence.invalid"
  )

  fun init(context: Context) {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val customBlocks = prefs.getStringSet(KEY_CUSTOM_BLOCKLIST, emptySet()) ?: emptySet()
    val customAllows = prefs.getStringSet(KEY_CUSTOM_ALLOWLIST, emptySet()) ?: emptySet()

    customBlockSet.clear()
    customBlockSet.addAll(customBlocks.map { it.lowercase().trim() })

    customAllowSet.clear()
    customAllowSet.addAll(customAllows.map { it.lowercase().trim() })

    threatsBlocked.set(prefs.getInt(KEY_THREATS_BLOCKED, 0))
    adsBlocked.set(prefs.getInt(KEY_ADS_BLOCKED, 0))
    totalQueries.set(prefs.getInt(KEY_TOTAL_QUERIES, 0))
  }

  fun evaluateDomain(context: Context, rawDomain: String): PolicyDecision {
    val domain = rawDomain.lowercase().trim().removeSuffix(".")
    totalQueries.incrementAndGet()

    // 1. Explicit Guardian / User Allowlist takes absolute priority
    if (isDomainInSet(domain, customAllowSet)) {
      return PolicyDecision(isBlocked = false, category = MatchCategory.NONE)
    }

    // 2. Explicit Guardian Custom Blocklist
    if (isDomainInSet(domain, customBlockSet)) {
      threatsBlocked.incrementAndGet()
      persistStats(context)
      return PolicyDecision(isBlocked = true, category = MatchCategory.CUSTOM_PARENT_BLOCK, matchedRule = domain)
    }

    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val blockAdult = prefs.getBoolean(KEY_BLOCK_ADULT, true)
    val blockMalware = prefs.getBoolean(KEY_BLOCK_MALWARE, true)
    val blockAds = prefs.getBoolean(KEY_BLOCK_ADS, true)
    val blockViolence = prefs.getBoolean(KEY_BLOCK_VIOLENCE, true)

    // 3. Malware & Phishing Hard Shield
    if (blockMalware && isDomainInSet(domain, MALWARE_PHISHING_DOMAINS)) {
      threatsBlocked.incrementAndGet()
      persistStats(context)
      return PolicyDecision(isBlocked = true, category = MatchCategory.MALWARE_PHISHING, matchedRule = domain)
    }

    // 4. Adult & Pornographic Content Shield
    if (blockAdult && isDomainInSet(domain, ADULT_DOMAINS)) {
      threatsBlocked.incrementAndGet()
      persistStats(context)
      return PolicyDecision(isBlocked = true, category = MatchCategory.ADULT_EXPLICIT, matchedRule = domain)
    }

    // 5. Graphic Violence & Gore Shield
    if (blockViolence && isDomainInSet(domain, GRAPHIC_VIOLENCE_DOMAINS)) {
      threatsBlocked.incrementAndGet()
      persistStats(context)
      return PolicyDecision(isBlocked = true, category = MatchCategory.GRAPHIC_VIOLENCE, matchedRule = domain)
    }

    // 6. Advertising & Telemetry Trackers Shield
    if (blockAds && isDomainInSet(domain, ADS_TRACKER_DOMAINS)) {
      adsBlocked.incrementAndGet()
      persistStats(context)
      return PolicyDecision(isBlocked = true, category = MatchCategory.ADS_TRACKERS, matchedRule = domain)
    }

    return PolicyDecision(isBlocked = false, category = MatchCategory.NONE)
  }

  private fun isDomainInSet(domain: String, set: Set<String>): Boolean {
    if (set.contains(domain)) return true
    // Subdomain suffix matching (e.g. ads.google.doubleclick.net matches doubleclick.net)
    var dotIdx = domain.indexOf('.')
    while (dotIdx != -1 && dotIdx < domain.length - 1) {
      val parentDomain = domain.substring(dotIdx + 1)
      if (set.contains(parentDomain)) return true
      dotIdx = domain.indexOf('.', dotIdx + 1)
    }
    return false
  }

  private fun persistStats(context: Context) {
    if (totalQueries.get() % 10 == 0) {
      context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
        .putInt(KEY_THREATS_BLOCKED, threatsBlocked.get())
        .putInt(KEY_ADS_BLOCKED, adsBlocked.get())
        .putInt(KEY_TOTAL_QUERIES, totalQueries.get())
        .apply()
    }
  }

  fun setCategoryConfigs(
    context: Context,
    adult: Boolean,
    malware: Boolean,
    ads: Boolean,
    violence: Boolean
  ) {
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
      .putBoolean(KEY_BLOCK_ADULT, adult)
      .putBoolean(KEY_BLOCK_MALWARE, malware)
      .putBoolean(KEY_BLOCK_ADS, ads)
      .putBoolean(KEY_BLOCK_VIOLENCE, violence)
      .apply()
  }

  fun updateCustomLists(
    context: Context,
    allowlist: Collection<String>,
    blocklist: Collection<String>
  ) {
    customAllowSet.clear()
    customAllowSet.addAll(allowlist.map { it.lowercase().trim() })

    customBlockSet.clear()
    customBlockSet.addAll(blocklist.map { it.lowercase().trim() })

    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
      .putStringSet(KEY_CUSTOM_ALLOWLIST, customAllowSet)
      .putStringSet(KEY_CUSTOM_BLOCKLIST, customBlockSet)
      .apply()
  }

  fun resetStats(context: Context) {
    threatsBlocked.set(0)
    adsBlocked.set(0)
    totalQueries.set(0)
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
      .putInt(KEY_THREATS_BLOCKED, 0)
      .putInt(KEY_ADS_BLOCKED, 0)
      .putInt(KEY_TOTAL_QUERIES, 0)
      .apply()
  }

  fun setUpstreamDns(context: Context, primary: String, secondary: String, label: String) {
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
      .putString(KEY_PRIMARY_DNS, primary.trim())
      .putString(KEY_SECONDARY_DNS, secondary.trim())
      .putString(KEY_DNS_LABEL, label.trim())
      .apply()
  }

  fun getUpstreamDns(context: Context): Triple<String, String, String> {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val primary = prefs.getString(KEY_PRIMARY_DNS, DEFAULT_PRIMARY_DNS) ?: DEFAULT_PRIMARY_DNS
    val secondary = prefs.getString(KEY_SECONDARY_DNS, DEFAULT_SECONDARY_DNS) ?: DEFAULT_SECONDARY_DNS
    val label = prefs.getString(KEY_DNS_LABEL, DEFAULT_DNS_LABEL) ?: DEFAULT_DNS_LABEL
    return Triple(primary, secondary, label)
  }
}
