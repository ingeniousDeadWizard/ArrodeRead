package com.arroderead

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.facebook.react.uimanager.ViewManager

class ArrodeReadPackage : BaseReactPackage() {
  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<in Nothing, in Nothing>> =
      listOf(ArrodeInkManager(), ArrodeViewportManager(), ArrodePdfImageManager())

  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
      when (name) {
        BookCatalogModule.NAME -> BookCatalogModule(reactContext)
        NativeReaderDeviceSpec.NAME -> ReaderDeviceModule(reactContext)
        NativeLauncherIconSpec.NAME -> LauncherIconModule(reactContext)
        else -> null
      }

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
        BookCatalogModule.NAME to BookCatalogModule::class.java.name,
        NativeReaderDeviceSpec.NAME to ReaderDeviceModule::class.java.name,
        NativeLauncherIconSpec.NAME to LauncherIconModule::class.java.name,
    ).mapValues { (name, className) -> ReactModuleInfo(name, className, false, false, false, true) }
  }
}
