package app.chinaatlas.review

import android.app.Activity
import com.google.android.play.core.review.ReviewManagerFactory
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AtlasPlayReviewModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AtlasPlayReview")

    AsyncFunction("requestReview") {
      try {
        val activity = appContext.currentActivity
        if (activity != null && ready(activity)) {
          val manager = ReviewManagerFactory.create(activity)
          // The activity-bound listener is removed on stop. Do not launch on
          // another activity or interpret the outcome of Google's dialog.
          manager.requestReviewFlow().addOnCompleteListener(activity) { task ->
            try {
              if (task.isSuccessful && ready(activity)) {
                manager.launchReviewFlow(activity, task.result)
              }
            } catch (_: Exception) { /* Optional, no fallback UI. */ }
          }
        }
      } catch (_: Exception) { /* Play Store missing or unavailable. */ }
      Unit
    }.runOnQueue(Queues.MAIN)
  }

  private fun ready(activity: Activity): Boolean =
    appContext.currentActivity === activity && !activity.isFinishing && !activity.isDestroyed &&
      activity.hasWindowFocus() &&
      activity.packageManager.getApplicationInfo("com.android.vending", 0).enabled
}
