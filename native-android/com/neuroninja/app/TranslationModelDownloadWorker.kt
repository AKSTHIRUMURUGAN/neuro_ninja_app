package com.neuroninja.app

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import androidx.work.workDataOf

/**
 * WorkManager worker that downloads ML Kit translation models reliably in the background
 * respecting Wi-Fi-only constraints unless the user explicitly consents to mobile data.
 */
class TranslationModelDownloadWorker(
  appContext: Context,
  params: WorkerParameters
) : CoroutineWorker(appContext, params) {

  companion object {
    const val KEY_SOURCE = "source"
    const val KEY_TARGET = "target"
    const val KEY_ALLOW_CELLULAR = "allow_cellular"
    const val KEY_ERROR = "error"
  }

  override suspend fun doWork(): Result {
    val source = inputData.getString(KEY_SOURCE) ?: "en"
    val target = inputData.getString(KEY_TARGET) ?: return Result.failure(
      workDataOf(KEY_ERROR to "Missing target language")
    )
    val allowCellular = inputData.getBoolean(KEY_ALLOW_CELLULAR, false)

    val engine = LocalTranslatorEngine()
    return try {
      val dl = engine.downloadModel(source, target, allowCellular)
      if (dl.isSuccess) {
        Result.success(workDataOf(KEY_SOURCE to source, KEY_TARGET to target))
      } else {
        Result.failure(
          workDataOf(
            KEY_SOURCE to source,
            KEY_TARGET to target,
            KEY_ERROR to (dl.exceptionOrNull()?.message ?: "Download failed")
          )
        )
      }
    } finally {
      engine.close()
    }
  }
}
