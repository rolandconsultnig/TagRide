package com.tagride.app

import android.app.Application
import com.tagride.app.di.ServiceLocator
import org.osmdroid.config.Configuration
import java.io.File

class TagRideApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        ServiceLocator.init(this)

        // Store osmdroid cache strictly inside app-private cacheDir so Android 10–15
        // Scoped Storage NEVER blocks map tile downloads or rendering.
        val osmdroidBase = File(applicationContext.cacheDir, "osmdroid").apply { mkdirs() }
        val osmdroidTiles = File(osmdroidBase, "tiles").apply { mkdirs() }

        Configuration.getInstance().apply {
            osmdroidBasePath = osmdroidBase
            osmdroidTileCache = osmdroidTiles
            load(applicationContext, getSharedPreferences("osmdroid", MODE_PRIVATE))
            osmdroidBasePath = osmdroidBase
            osmdroidTileCache = osmdroidTiles
            userAgentValue = "TagRideAndroid/1.3 (https://tagride.online; support@tagride.online)"
            tileDownloadThreads = 4
            tileDownloadMaxQueueSize = 40
            tileFileSystemCacheMaxBytes = 100L * 1024L * 1024L
            isMapViewHardwareAccelerated = true
        }
    }
}
