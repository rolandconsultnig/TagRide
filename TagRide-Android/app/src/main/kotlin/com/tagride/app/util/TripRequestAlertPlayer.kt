package com.tagride.app.util

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin

/**
 * Generates TagRide's signature, unmistakable musical alert chimes using pure PCM synthesis
 * (zero external audio files or API dependencies):
 *  - Incoming Trip Request: distinctive rising 4-note TagRide bell arpeggio (E5 -> G#5 -> B5 -> E6)
 *    with warm harmonic shimmer + double top bell, repeating cleanly until accepted/declined.
 *  - Incoming Chat Message: crisp, friendly 2-note pop chime (A5 -> E6).
 */
class TripRequestAlertPlayer(private val context: Context) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var loopJob: Job? = null
    @Volatile
    private var activeTrack: AudioTrack? = null

    fun startIncomingTripAlert() {
        stopIncomingTripAlert()
        loopJob = scope.launch {
            val pcm = buildSignatureTripChimePcm()
            while (isActive) {
                vibrateTripPattern()
                playPcm(pcm, usage = AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                delay(1_600L)
            }
        }
    }

    fun stopIncomingTripAlert() {
        loopJob?.cancel()
        loopJob = null
        runCatching {
            activeTrack?.pause()
            activeTrack?.flush()
            activeTrack?.stop()
            activeTrack?.release()
        }
        activeTrack = null
    }

    fun playChatPing() {
        scope.launch {
            vibrateShortTick()
            val pcm = buildChatPingPcm()
            playPcm(pcm, usage = AudioAttributes.USAGE_NOTIFICATION)
        }
    }

    fun release() {
        stopIncomingTripAlert()
    }

    private fun vibrateTripPattern() {
        runCatching {
            @Suppress("DEPRECATION")
            val vibrator = context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator ?: return
            val pattern = longArrayOf(0, 180, 90, 180, 90, 260)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1))
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(pattern, -1)
            }
        }
    }

    private fun vibrateShortTick() {
        runCatching {
            @Suppress("DEPRECATION")
            val vibrator = context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator ?: return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createOneShot(70, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(70)
            }
        }
    }

    private fun playPcm(pcm: ShortArray, usage: Int) {
        val byteLen = pcm.size * 2
        val minBuf = AudioTrack.getMinBufferSize(
            SAMPLE_RATE,
            AudioFormat.CHANNEL_OUT_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
        )
        val bufferSize = maxOf(byteLen, minBuf)
        val attrs = AudioAttributes.Builder()
            .setUsage(usage)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        val format = AudioFormat.Builder()
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setSampleRate(SAMPLE_RATE)
            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
            .build()

        val track = runCatching {
            AudioTrack.Builder()
                .setAudioAttributes(attrs)
                .setAudioFormat(format)
                .setBufferSizeInBytes(bufferSize)
                .setTransferMode(AudioTrack.MODE_STATIC)
                .build()
        }.getOrNull() ?: return

        try {
            activeTrack = track
            track.write(pcm, 0, pcm.size)
            track.play()
            val durationMs = (pcm.size * 1000L) / SAMPLE_RATE
            Thread.sleep(durationMs + 80L)
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
        } catch (_: Throwable) {
            // ignore device audio focus contention
        } finally {
            runCatching {
                track.stop()
                track.release()
            }
            if (activeTrack === track) activeTrack = null
        }
    }

    companion object {
        private const val SAMPLE_RATE = 44_100

        /**
         * Signature TagRide Dispatch Chime (~1.15s):
         * Crisp rising E-major bell arpeggio (E5 -> G#5 -> B5 -> E6) with a bright double bell finish.
         */
        private fun buildSignatureTripChimePcm(): ShortArray {
            val totalSamples = (SAMPLE_RATE * 1.15).toInt()
            val mix = DoubleArray(totalSamples)
            data class BellNote(val startSec: Double, val freqHz: Double, val durSec: Double, val amp: Double)
            val notes = listOf(
                BellNote(0.00, 659.25, 0.28, 0.55),  // E5
                BellNote(0.13, 830.61, 0.28, 0.60),  // G#5
                BellNote(0.26, 987.77, 0.30, 0.65),  // B5
                BellNote(0.40, 1318.51, 0.38, 0.78), // E6 (bright peak)
                BellNote(0.68, 1318.51, 0.44, 0.85), // E6 double-chime signature finish
                BellNote(0.68, 987.77, 0.40, 0.32),  // B5 harmonic warmth
            )
            for (note in notes) {
                val startIdx = (note.startSec * SAMPLE_RATE).toInt()
                val noteSamples = (note.durSec * SAMPLE_RATE).toInt()
                for (i in 0 until noteSamples) {
                    val idx = startIdx + i
                    if (idx >= totalSamples) break
                    val t = i.toDouble() / SAMPLE_RATE
                    val attack = (i.toDouble() / (0.008 * SAMPLE_RATE)).coerceAtMost(1.0)
                    val decay = exp(-6.5 * t)
                    val fundamental = sin(2.0 * PI * note.freqHz * t)
                    val overtone2 = 0.30 * sin(2.0 * PI * (note.freqHz * 2.0) * t)
                    val overtone3 = 0.12 * sin(2.0 * PI * (note.freqHz * 3.0) * t)
                    mix[idx] += note.amp * attack * decay * (fundamental + overtone2 + overtone3)
                }
            }
            return ShortArray(totalSamples) { i ->
                (mix[i].coerceIn(-1.0, 1.0) * Short.MAX_VALUE * 0.92).toInt().toShort()
            }
        }

        /** Short 2-note friendly chat pop chime (~0.32s): A5 -> E6 */
        private fun buildChatPingPcm(): ShortArray {
            val totalSamples = (SAMPLE_RATE * 0.32).toInt()
            val mix = DoubleArray(totalSamples)
            val notes = listOf(
                Triple(0.00, 880.0, 0.14),   // A5
                Triple(0.10, 1318.5, 0.20),  // E6
            )
            for ((startSec, freq, durSec) in notes) {
                val startIdx = (startSec * SAMPLE_RATE).toInt()
                val n = (durSec * SAMPLE_RATE).toInt()
                for (i in 0 until n) {
                    val idx = startIdx + i
                    if (idx >= totalSamples) break
                    val t = i.toDouble() / SAMPLE_RATE
                    val attack = (i.toDouble() / (0.006 * SAMPLE_RATE)).coerceAtMost(1.0)
                    val decay = exp(-14.0 * t)
                    mix[idx] += 0.72 * attack * decay * (sin(2.0 * PI * freq * t) + 0.25 * sin(4.0 * PI * freq * t))
                }
            }
            return ShortArray(totalSamples) { i ->
                (mix[i].coerceIn(-1.0, 1.0) * Short.MAX_VALUE * 0.85).toInt().toShort()
            }
        }
    }
}
