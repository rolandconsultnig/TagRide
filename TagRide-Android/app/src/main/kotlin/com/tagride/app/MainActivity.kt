package com.tagride.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.tagride.app.navigation.TagRideApp
import com.tagride.app.ui.components.AppUpdateDialog
import com.tagride.app.ui.theme.TagRideTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            TagRideTheme {
                TagRideApp()
                AppUpdateDialog()
            }
        }
    }
}
