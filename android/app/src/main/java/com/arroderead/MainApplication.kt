package com.arroderead

import android.app.Application
import android.os.Process
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          add(ArrodeReadPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    // The isolated PDF service has a separate UID and needs no React runtime.
    if (Process.myUid() == applicationInfo.uid) loadReactNative(this)
  }
}
