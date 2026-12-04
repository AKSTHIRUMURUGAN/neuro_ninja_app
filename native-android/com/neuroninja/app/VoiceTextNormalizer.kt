package com.neuroninja.app

object VoiceTextNormalizer {
  private val SENTENCE_SPLIT_REGEX = Regex("(?<=[.!?।\\n])\\s+")
  private val CURRENCY_INR_REGEX = Regex("₹\\s*([0-9,]+)")
  private val CURRENCY_USD_REGEX = Regex("\\$\\s*([0-9,]+)")
  private val PERCENT_REGEX = Regex("(\\d+)%")
  private val MINUTES_REGEX = Regex("\\b(\\d+)m\\b")

  fun normalize(raw: String): String {
    var out = raw.trim()
    out = CURRENCY_INR_REGEX.replace(out) { m -> "${m.groupValues[1].replace(",", "")} rupees" }
    out = CURRENCY_USD_REGEX.replace(out) { m -> "${m.groupValues[1].replace(",", "")} dollars" }
    out = PERCENT_REGEX.replace(out) { m -> "${m.groupValues[1]} percent" }
    out = MINUTES_REGEX.replace(out) { m -> "${m.groupValues[1]} minutes" }
    return out
  }

  fun splitIntoSentences(raw: String): List<String> {
    val normalized = normalize(raw)
    if (normalized.isBlank()) return emptyList()
    return normalized
      .split(SENTENCE_SPLIT_REGEX)
      .map { it.trim() }
      .filter { it.isNotEmpty() }
  }
}
