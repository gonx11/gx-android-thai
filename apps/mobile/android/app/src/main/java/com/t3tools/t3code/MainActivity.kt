package com.t3tools.t3code
import expo.modules.splashscreen.SplashScreenManager

import android.os.Build
import android.os.Bundle
import androidx.activity.OnBackPressedCallback
import com.facebook.react.uimanager.DisplayMetricsHolder
import android.view.View
import android.util.DisplayMetrics
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.content.Intent
import android.view.ViewTreeObserver

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

import expo.modules.ReactActivityDelegateWrapper

class MainActivity : ReactActivity() {
  // Routes predictive-back gestures to JS on Android 13-15, where react-native
  // registers no OnBackPressedDispatcher callback of its own (it only does on
  // Android 16+). Registered in onCreate; added by withAndroidPredictiveBackCompat.
  private val predictiveBackCompatCallback = object : OnBackPressedCallback(true) {
    override fun handleOnBackPressed() {
      isEnabled = false
      onBackPressed()
      isEnabled = true
    }
  }

  private var preDrawMetricsListener: ViewTreeObserver.OnPreDrawListener? = null

  // Expo constructs the root view after onCreate; its constructor resets metrics.
  override fun setContentView(view: View?) {
    super.setContentView(view)
    bindWindowDisplayMetrics()
    // After a rotation, ReactRootView's global layout listener resets metrics to the
    // display's. Pre-draw runs after every global layout listener in that traversal.
    val observer = window.decorView.viewTreeObserver
    preDrawMetricsListener?.let {
      if (observer.isAlive) observer.removeOnPreDrawListener(it)
    }
    val listener = ViewTreeObserver.OnPreDrawListener {
      if (DisplayMetricsHolder.getScreenDisplayMetrics().densityDpi != resources.displayMetrics.densityDpi) {
        bindWindowDisplayMetrics()
      }
      true
    }
    preDrawMetricsListener = listener
    if (observer.isAlive) {
      observer.addOnPreDrawListener(listener)
    }
  }

  override fun onDestroy() {
    preDrawMetricsListener?.let {
      val observer = window?.decorView?.viewTreeObserver
      if (observer != null && observer.isAlive) {
        observer.removeOnPreDrawListener(it)
      }
    }
    preDrawMetricsListener = null
    super.onDestroy()
  }

  private fun bindWindowDisplayMetrics() {
    DisplayMetricsHolder.initDisplayMetrics(this)
    val activityMetrics = resources.displayMetrics
    // Fabric measures text off the main thread; publish the corrected metrics whole.
    DisplayMetricsHolder.setScreenDisplayMetrics(
      DisplayMetrics().apply {
        setTo(DisplayMetricsHolder.getScreenDisplayMetrics())
        density = activityMetrics.density
        densityDpi = activityMetrics.densityDpi
      },
    )
  }

  // Applied in onCreate and re-applied on fold/unfold; added by
  // withAndroidTabletOrientation.
  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    bindWindowDisplayMetrics()
    applyTabletOrientation()
  }

  private fun isTelevision(): Boolean {
    val uiModeType = resources.configuration.uiMode and Configuration.UI_MODE_TYPE_MASK
    return uiModeType == Configuration.UI_MODE_TYPE_TELEVISION ||
      packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK)
  }

  private fun applyTabletOrientation() {
    requestedOrientation = if (isTelevision()) {
      ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
    } else if (resources.configuration.smallestScreenWidthDp >= 600) {
      ActivityInfo.SCREEN_ORIENTATION_FULL_USER
    } else {
      ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
    }
  }

  // Drops a replayed deep-link, notification, or shortcut intent when launched from Recents
  // or recreated after JS already consumed it; added by withAndroidFreshLaunchIntent.
  private var launchIntentConsumed = false

  override fun onSaveInstanceState(outState: Bundle) {
    super.onSaveInstanceState(outState)
    val consumed =
      launchIntentConsumed ||
        intent?.getBooleanExtra("com.t3tools.t3code.LAUNCH_INTENT_CONSUMED", false) == true
    outState.putBoolean("com.t3tools.t3code.STATE_LAUNCH_INTENT_CONSUMED", consumed)
  }

  private fun dropReplayedLaunchIntent(savedInstanceState: Bundle?) {
    val currentIntent = intent ?: return
    val launchedFromHistory =
      (currentIntent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0
    val previouslyConsumed =
      savedInstanceState?.getBoolean("com.t3tools.t3code.STATE_LAUNCH_INTENT_CONSUMED", false) == true
    if (!launchedFromHistory && !previouslyConsumed) return
    if (currentIntent.data?.host == "expo-development-client") return
    // Expo must read share payloads before the inbox durably persists and acknowledges them.
    if (
      currentIntent.action == Intent.ACTION_SEND ||
      currentIntent.action == Intent.ACTION_SEND_MULTIPLE
    ) {
      return
    }
    launchIntentConsumed = true
    setIntent(
      Intent(Intent.ACTION_MAIN)
        .addCategory(Intent.CATEGORY_LAUNCHER)
        .putExtra("com.t3tools.t3code.LAUNCH_INTENT_CONSUMED", true),
    )
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    applyTabletOrientation()
    dropReplayedLaunchIntent(savedInstanceState)
    // Set the theme to AppTheme BEFORE onCreate to support
    // coloring the background, status bar, and navigation bar.
    // This is required for expo-splash-screen.
    // setTheme(R.style.AppTheme);
    // @generated begin expo-splashscreen - expo prebuild (DO NOT MODIFY) sync-f3ff59a738c56c9a6119210cb55f0b613eb8b6af
    SplashScreenManager.registerOnActivity(this)
    // @generated end expo-splashscreen
    super.onCreate(null)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && Build.VERSION.SDK_INT < Build.VERSION_CODES.BAKLAVA) {
      onBackPressedDispatcher.addCallback(this, predictiveBackCompatCallback)
    }
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "main"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate {
    return ReactActivityDelegateWrapper(
          this,
          BuildConfig.IS_NEW_ARCHITECTURE_ENABLED,
          object : DefaultReactActivityDelegate(
              this,
              mainComponentName,
              fabricEnabled
          ){})
  }

  /**
    * Align the back button behavior with Android S
    * where moving root activities to background instead of finishing activities.
    * @see <a href="https://developer.android.com/reference/android/app/Activity#onBackPressed()">onBackPressed</a>
    */
  override fun invokeDefaultOnBackPressed() {
    predictiveBackCompatCallback.isEnabled = false
    try {
      invokeDefaultOnBackPressedLegacy()
    } finally {
      predictiveBackCompatCallback.isEnabled = true
    }
  }

  private fun invokeDefaultOnBackPressedLegacy() {
      if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.R) {
          if (!moveTaskToBack(false)) {
              // For non-root activities, use the default implementation to finish them.
              super.invokeDefaultOnBackPressed()
          }
          return
      }

      // Use the default back button implementation on Android S
      // because it's doing more than [Activity.moveTaskToBack] in fact.
      super.invokeDefaultOnBackPressed()
  }
}
