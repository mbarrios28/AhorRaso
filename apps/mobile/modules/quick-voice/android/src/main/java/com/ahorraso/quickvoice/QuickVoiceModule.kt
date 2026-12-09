package com.ahorraso.quickvoice

import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.drawable.Icon
import android.os.Build
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.atomic.AtomicBoolean

private const val ACTION = "com.ahorraso.action.QUICK_VOICE"
private const val SHORTCUT_ID = "quick-voice"

class QuickVoiceModule : Module() {
  private val pending = AtomicBoolean(false)
  private val checkedLaunchIntent = AtomicBoolean(false)

  private fun isQuickVoiceIntent(intent: Intent?): Boolean =
    intent?.action == ACTION && intent.data == null

  override fun definition() = ModuleDefinition {
    Name("AhorRasoQuickVoice")
    Events("shortcutRequested")

    OnNewIntent { intent ->
      if (isQuickVoiceIntent(intent)) {
        pending.set(true)
        sendEvent("shortcutRequested")
      }
    }

    Function("consumeShortcut") {
      val activity = appContext.currentActivity
      val coldStart = activity != null && checkedLaunchIntent.compareAndSet(false, true) &&
        isQuickVoiceIntent(activity.intent)
      pending.getAndSet(false) || coldStart
    }

    AsyncFunction("registerShortcut") {
      val activity = appContext.currentActivity ?: return@AsyncFunction false
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return@AsyncFunction false
      val manager = activity.getSystemService(ShortcutManager::class.java) ?: return@AsyncFunction false
      if (manager.dynamicShortcuts.any { it.id == SHORTCUT_ID }) return@AsyncFunction true
      val intent = Intent(ACTION).setClass(activity, activity.javaClass)
        .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      val shortcut = ShortcutInfo.Builder(activity, SHORTCUT_ID)
        .setShortLabel("Registrar por voz")
        .setIcon(Icon.createWithResource(activity, android.R.drawable.ic_btn_speak_now))
        .setIntent(intent)
        .build()
      manager.addDynamicShortcuts(listOf(shortcut))
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("closeShortcut") {
      appContext.currentActivity?.moveTaskToBack(true) == true
    }.runOnQueue(Queues.MAIN)
  }
}
