package com.tagride.app.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import com.tagride.app.R
import com.tagride.app.ui.theme.OxBlood
import com.tagride.app.ui.theme.ZebraIvory

@Composable
fun TagRideHeroCard(
    isDriver: Boolean,
    modifier: Modifier = Modifier,
    compact: Boolean = false,
    showLogo: Boolean = true,
    caption: String = if (isDriver) "DRIVER ACCOUNT" else "RIDER ACCOUNT",
) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(if (compact) 20.dp else 26.dp),
        shadowElevation = 4.dp,
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(if (compact) 136.dp else 190.dp),
        ) {
            Image(
                painter = painterResource(
                    if (isDriver) R.drawable.tagride_driver_hero else R.drawable.tagride_rider_hero,
                ),
                contentDescription = null,
                contentScale = ContentScale.Crop,
                alignment = when {
                    compact && isDriver -> Alignment.TopEnd
                    compact -> Alignment.BottomEnd
                    else -> Alignment.CenterEnd
                },
                modifier = Modifier.fillMaxSize(),
            )
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.verticalGradient(
                            0f to Color.Black.copy(alpha = 0.34f),
                            0.48f to OxBlood.copy(alpha = 0.08f),
                            1f to OxBlood.copy(alpha = 0.9f),
                        ),
                    ),
            )
            TagRideZebraBand(
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .fillMaxWidth()
                    .height(9.dp),
            )
            if (showLogo) {
                Image(
                    painter = painterResource(R.drawable.tagride_logo_white),
                    contentDescription = "TagRide",
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(18.dp)
                        .size(width = 126.dp, height = 38.dp),
                )
            }
            Surface(
                color = OxBlood.copy(alpha = 0.82f),
                contentColor = Color.White,
                shape = RoundedCornerShape(50),
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .padding(18.dp),
            ) {
                Text(
                    text = caption,
                    style = MaterialTheme.typography.labelMedium,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                )
            }
        }
    }
}

@Composable
fun TagRideZebraBand(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        drawRect(OxBlood)
        val stripeWidth = 7.dp.toPx()
        val spacing = 25.dp.toPx()
        var start = -size.height
        while (start < size.width + size.height) {
            drawLine(
                color = ZebraIvory,
                start = Offset(start, size.height),
                end = Offset(start + size.height, 0f),
                strokeWidth = stripeWidth,
            )
            start += spacing
        }
    }
}
