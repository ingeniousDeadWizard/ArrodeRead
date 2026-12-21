package com.arroderead

import android.content.ComponentName
import android.content.pm.PackageManager
import android.os.Build
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext

class LauncherIconModule(private val context: ReactApplicationContext) : NativeLauncherIconSpec(context) {
  private val aliases = listOf("Mono", "Lavender", "Charcoal", "Midnight", "Teal", "Paper")
      .associate { it.lowercase() to ComponentName(context, "${context.packageName}.launcher.$it") }

  override fun setIcon(themeId: String, promise: Promise) {
    try {
      val target = aliases.getValue(themeId)
      val manager = context.packageManager
      // Enable the new entry first on Android versions without atomic updates.
      val changes = buildList {
        for (component in listOf(target) + (aliases.values - target)) {
          val enabled = when (manager.getComponentEnabledSetting(component)) {
            PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> component == aliases.getValue("lavender")
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
            else -> false
          }
          val selected = component == target
          if (enabled != selected) {
            val state = if (selected) PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                        else PackageManager.COMPONENT_ENABLED_STATE_DISABLED
            add(component to state)
          }
        }
      }
      if (changes.isNotEmpty()) {
        if (Build.VERSION.SDK_INT >= 33) {
          manager.setComponentEnabledSettings(changes.map { (component, state) ->
            PackageManager.ComponentEnabledSetting(component, state, PackageManager.DONT_KILL_APP)
          })
        } else {
          for ((component, state) in changes) {
            manager.setComponentEnabledSetting(component, state, PackageManager.DONT_KILL_APP)
          }
        }
      }
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("ICON_ERROR", "Could not update the launcher icon", error)
    }
  }
}
