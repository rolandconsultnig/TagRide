package com.tagride.app

import android.app.Application
import com.tagride.app.di.ServiceLocator
import org.osmdroid.config.Configuration

class TagRideApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        ServiceLocator.init(this)
        Configuration.getInstance().apply {
            load(applicationContext, getSharedPreferences("osmdroid", MODE_PRIVATE))
            userAgentValue = packageName
        }
    }
}
