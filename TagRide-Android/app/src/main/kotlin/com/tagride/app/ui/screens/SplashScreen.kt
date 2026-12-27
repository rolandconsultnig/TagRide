package com.tagride.app.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import com.tagride.app.BuildConfig
import com.tagride.app.R
import androidx.compose.foundation.layout.fillMaxWidth
import com.tagride.app.ui.components.TagRideZebraBand
import com.tagride.app.ui.theme.BrandDark
import com.tagride.app.ui.theme.OxBlood

@Composable
fun SplashScreen() {
    val isDriver = BuildConfig.APP_ROLE == "driver"
    val splashAccent = if (isDriver) Color(0xFF022C22) else OxBlood
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(if (isDriver) Color(0xFF022C22) else BrandDark),
    ) {
        Image(
            painter = painterResource(
                if (isDriver) R.drawable.tagride_driver_hero else R.drawable.tagride_rider_hero,
            ),
            contentDescription = null,
            contentScale = ContentScale.Crop,
            alignment = Alignment.CenterEnd,
            modifier = Modifier.fillMaxSize(),
        )
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        0f to Color.Black.copy(alpha = 0.22f),
                        0.42f to splashAccent.copy(alpha = 0.36f),
                        1f to splashAccent.copy(alpha = 0.95f),
                    ),
                ),
        )
        TagRideZebraBand(
            modifier = Modifier
                .fillMaxWidth()
                .height(10.dp),
        )
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = 28.dp, vertical = 32.dp),
            verticalArrangement = androidx.compose.foundation.layout.Arrangement.Bottom,
        ) {
            Surface(
                color = Color.White.copy(alpha = 0.16f),
                contentColor = Color.White,
                shape = RoundedCornerShape(50),
            ) {
                Text(
                    text = if (isDriver) "TAGRIDE DRIVER" else "TAGRIDE RIDER",
                    style = MaterialTheme.typography.labelMedium,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                )
            }
            Spacer(Modifier.height(18.dp))
            Image(
                painter = painterResource(R.drawable.tagride_logo_white),
                contentDescription = "TagRide",
                modifier = Modifier.size(width = 210.dp, height = 66.dp),
            )
            Spacer(Modifier.height(8.dp))
            Text(
                text = if (isDriver) "Your vehicle. Your business." else "Tag Along. Ride Easy.",
                color = Color.White,
                style = MaterialTheme.typography.headlineSmall,
            )
            Spacer(Modifier.height(8.dp))
            Text(
                text = if (isDriver) {
                    "Professional tools for every trip and every earning goal."
                } else {
                    "Comfortable journeys, clear pricing and trusted drivers."
                },
                color = Color.White.copy(alpha = 0.86f),
                style = MaterialTheme.typography.bodyLarge,
            )
            Spacer(Modifier.height(28.dp))
            CircularProgressIndicator(
                color = Color.White,
                strokeWidth = 2.dp,
                modifier = Modifier.size(24.dp),
            )
        }
    }
}
