package com.tara3d.scanner.ar

import android.app.Activity
import android.content.Context
import com.google.ar.core.ArCoreApk
import com.google.ar.core.CameraConfig
import com.google.ar.core.CameraConfigFilter
import com.google.ar.core.Config
import com.google.ar.core.Session
import com.google.ar.core.TrackingFailureReason
import com.google.ar.core.exceptions.UnavailableApkTooOldException
import com.google.ar.core.exceptions.UnavailableArcoreNotInstalledException
import com.google.ar.core.exceptions.UnavailableDeviceNotCompatibleException
import com.google.ar.core.exceptions.UnavailableSdkTooOldException
import com.google.ar.core.exceptions.UnavailableUserDeclinedInstallationException
import java.util.EnumSet

object ArSupport {

    /**
     * Makes sure Google Play Services for AR is installed. Returns false when an install was
     * requested (the activity is paused and should call again from onResume).
     */
    fun ensureInstalled(activity: Activity, userRequested: Boolean): Boolean =
        when (ArCoreApk.getInstance().requestInstall(activity, userRequested)) {
            ArCoreApk.InstallStatus.INSTALLED -> true
            else -> false
        }

    fun isSupported(context: Context): Boolean? {
        val a = ArCoreApk.getInstance().checkAvailability(context)
        if (a.isTransient) return null
        return a.isSupported
    }

    class BackSession(val session: Session, val depthSupported: Boolean, val cameraConfig: CameraConfig)

    /** Rear camera session: depth enabled when available, highest CPU image resolution, ToF if present. */
    fun createBackSession(context: Context): BackSession {
        val session = Session(context)
        val cfg = chooseCameraConfig(session, CameraConfig.FacingDirection.BACK)
        if (cfg != null) session.cameraConfig = cfg
        val config = Config(session)
        config.focusMode = Config.FocusMode.AUTO
        config.updateMode = Config.UpdateMode.LATEST_CAMERA_IMAGE
        config.planeFindingMode = Config.PlaneFindingMode.HORIZONTAL
        config.lightEstimationMode = Config.LightEstimationMode.DISABLED
        config.instantPlacementMode = Config.InstantPlacementMode.DISABLED
        val depth = session.isDepthModeSupported(Config.DepthMode.AUTOMATIC)
        config.depthMode = if (depth) Config.DepthMode.AUTOMATIC else Config.DepthMode.DISABLED
        session.configure(config)
        return BackSession(session, depth, session.cameraConfig)
    }

    /** Front camera session with the 468-point face mesh. */
    fun createFaceSession(context: Context): Session {
        val session = Session(context)
        val cfg = chooseCameraConfig(session, CameraConfig.FacingDirection.FRONT)
            ?: throw IllegalStateException("Ön kamera ARCore tarafından desteklenmiyor")
        session.cameraConfig = cfg
        val config = Config(session)
        config.augmentedFaceMode = Config.AugmentedFaceMode.MESH3D
        config.updateMode = Config.UpdateMode.LATEST_CAMERA_IMAGE
        config.planeFindingMode = Config.PlaneFindingMode.DISABLED
        config.lightEstimationMode = Config.LightEstimationMode.DISABLED
        config.depthMode = Config.DepthMode.DISABLED
        session.configure(config)
        return session
    }

    private fun chooseCameraConfig(session: Session, facing: CameraConfig.FacingDirection): CameraConfig? {
        val filter = CameraConfigFilter(session).setFacingDirection(facing)
        val all = session.getSupportedCameraConfigs(filter)
        if (all.isEmpty()) return null
        fun score(c: CameraConfig): Long {
            val img = c.imageSize
            val px = img.width.toLong() * img.height
            val pxScore = if (img.width <= 1920) px else px / 4 // very large CPU images slow everything down
            val tof = if (c.depthSensorUsage == CameraConfig.DepthSensorUsage.REQUIRE_AND_USE) 1L shl 40 else 0L
            val fps = if (c.fpsRange.upper >= 30) 1L shl 36 else 0L
            return tof + fps + pxScore
        }
        return all.maxByOrNull { score(it) }
    }

    fun describe(e: Throwable): String = when (e) {
        is UnavailableArcoreNotInstalledException, is UnavailableUserDeclinedInstallationException ->
            "Google Play Hizmetleri (AR) kurulu değil. Lütfen Play Store'dan \"Google Play Services for AR\" uygulamasını yükleyin."
        is UnavailableApkTooOldException -> "Google Play Hizmetleri (AR) güncel değil. Lütfen güncelleyin."
        is UnavailableSdkTooOldException -> "Bu uygulama ARCore için çok eski. Lütfen uygulamayı güncelleyin."
        is UnavailableDeviceNotCompatibleException -> "Bu cihaz ARCore'u desteklemiyor."
        else -> "AR oturumu başlatılamadı: ${e.message ?: e.javaClass.simpleName}"
    }

    fun trackingHint(reason: TrackingFailureReason): String = when (reason) {
        TrackingFailureReason.NONE -> ""
        TrackingFailureReason.BAD_STATE -> "İzleme hatası, lütfen bekleyin"
        TrackingFailureReason.INSUFFICIENT_LIGHT -> "Ortam çok karanlık – daha fazla ışık gerekli"
        TrackingFailureReason.EXCESSIVE_MOTION -> "Çok hızlı hareket ediyorsunuz – yavaşlayın"
        TrackingFailureReason.INSUFFICIENT_FEATURES -> "Yüzeyde yeterli detay yok – dokulu bir alana bakın"
        TrackingFailureReason.CAMERA_UNAVAILABLE -> "Kamera kullanılamıyor"
        else -> "İzleme kayboldu"
    }
}
