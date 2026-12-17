package com.tara3d.scanner.ar

import android.app.Activity
import android.content.Context
import android.hardware.display.DisplayManager
import android.os.Build
import android.view.Display
import android.view.WindowManager
import com.google.ar.core.Session

/** Keeps ARCore's display geometry in sync with the view size and screen rotation. */
class DisplayRotationHelper(private val activity: Activity) : DisplayManager.DisplayListener {
    private var viewportChanged = false
    private var width = 0
    private var height = 0
    private val displayManager = activity.getSystemService(Context.DISPLAY_SERVICE) as DisplayManager

    @Suppress("DEPRECATION")
    private val display: Display
        get() = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) activity.display!!
        else (activity.getSystemService(Context.WINDOW_SERVICE) as WindowManager).defaultDisplay

    fun onResume() = displayManager.registerDisplayListener(this, null)
    fun onPause() = displayManager.unregisterDisplayListener(this)

    fun onSurfaceChanged(w: Int, h: Int) {
        width = w; height = h
        viewportChanged = true
    }

    fun updateSessionIfNeeded(session: Session) {
        if (viewportChanged) {
            session.setDisplayGeometry(display.rotation, width, height)
            viewportChanged = false
        }
    }

    override fun onDisplayAdded(displayId: Int) {}
    override fun onDisplayRemoved(displayId: Int) {}
    override fun onDisplayChanged(displayId: Int) { viewportChanged = true }
}
