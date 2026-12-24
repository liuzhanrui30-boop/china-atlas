package app.chinaatlas.signin

import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialManagerCallback
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.GetCredentialInterruptedException
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException
import androidx.credentials.exceptions.GetCredentialUnsupportedException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executor
import java.util.concurrent.atomic.AtomicReference

class AtlasGoogleSignInModule : Module() {
  private class Attempt(val promise: Promise, val signal: CancellationSignal = CancellationSignal())
  private val active = AtomicReference<Attempt?>(null)
  private val handler = Handler(Looper.getMainLooper())
  private val main = Executor { handler.post(it) }

  override fun definition() = ModuleDefinition {
    Name("AtlasGoogleSignIn")

    Function("isAvailable") {
      try {
        val context = appContext.reactContext
        context != null && GoogleApiAvailability.getInstance()
          .isGooglePlayServicesAvailable(context) == ConnectionResult.SUCCESS
      } catch (_: Exception) {
        false
      }
    }

    AsyncFunction("signIn") { webClientId: String, nonce: String, promise: Promise ->
      val attempt = Attempt(promise)
      if (active.compareAndSet(null, attempt)) {
        start(webClientId, nonce, attempt)
      } else {
        promise.resolve(mapOf("status" to "cancelled"))
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("clear") { promise: Promise ->
      cancel()
      try {
        val context = appContext.reactContext
        if (context == null) {
          promise.resolve()
        } else {
          CredentialManager.create(context).clearCredentialStateAsync(
            ClearCredentialStateRequest(), null, main,
            object : CredentialManagerCallback<Void?, ClearCredentialException> {
              override fun onResult(result: Void?) = promise.resolve()
              override fun onError(e: ClearCredentialException) = promise.resolve()
            }
          )
        }
      } catch (_: Exception) {
        promise.resolve()
      }
    }.runOnQueue(Queues.MAIN)

    OnActivityDestroys { cancel() }
    OnDestroy { cancel() }
  }

  private fun cancel() {
    val attempt = active.getAndSet(null) ?: return
    try { attempt.signal.cancel() } catch (_: Exception) { }
    attempt.promise.resolve(mapOf("status" to "cancelled"))
  }

  private fun finish(attempt: Attempt, status: String, token: String? = null) {
    if (!active.compareAndSet(attempt, null)) return
    if (token == null) attempt.promise.resolve(mapOf("status" to status))
    else attempt.promise.resolve(mapOf("status" to "token", "token" to token))
  }

  private fun start(client: String, nonce: String, attempt: Attempt) {
    try {
      val activity = appContext.currentActivity
      if (activity == null || activity.isFinishing || activity.isDestroyed) {
        finish(attempt, "cancelled")
        return
      }
      val option = GetSignInWithGoogleOption.Builder(client).setNonce(nonce).build()
      val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
      CredentialManager.create(activity).getCredentialAsync(
        activity, request, attempt.signal, main,
        object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
          override fun onResult(result: GetCredentialResponse) {
            if (active.get() !== attempt) return
            if (activity.isFinishing || activity.isDestroyed) {
              finish(attempt, "cancelled")
              return
            }
            try {
              val credential = result.credential
              if (credential !is CustomCredential ||
                  credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                finish(attempt, "failed")
                return
              }
              val token = GoogleIdTokenCredential.createFrom(credential.data).idToken
              if (token.isBlank()) finish(attempt, "failed") else finish(attempt, "token", token)
            } catch (_: GoogleIdTokenParsingException) {
              finish(attempt, "failed")
            } catch (_: Exception) {
              finish(attempt, "failed")
            }
          }

          override fun onError(e: GetCredentialException) {
            val status = when (e) {
              is GetCredentialCancellationException -> "cancelled"
              is GetCredentialProviderConfigurationException,
              is GetCredentialUnsupportedException,
              is NoCredentialException -> "unavailable"
              is GetCredentialInterruptedException -> "failed"
              else -> "failed"
            }
            finish(attempt, status)
          }
        }
      )
    } catch (_: Exception) {
      finish(attempt, "failed")
    }
  }
}
