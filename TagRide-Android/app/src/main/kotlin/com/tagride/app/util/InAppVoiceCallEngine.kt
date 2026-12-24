package com.tagride.app.util

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.NoiseSuppressor
import android.util.Base64
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.sin

/**
 * Full-duplex, ultra-low-bandwidth (8 kHz G.711 μ-law, ~8 KB/s) in-app voice call engine.
 * Works over TagRide's existing encrypted WSS Socket.IO connection with zero paid VoIP API keys
 * and zero NAT/CGNAT failures on Nigerian mobile networks.
 */
class InAppVoiceCallEngine(private val context: Context) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager

    private var recordJob: Job? = null
    private var ringJob: Job? = null
    private var audioRecord: AudioRecord? = null
    private var audioTrack: AudioTrack? = null
    private var echoCanceler: AcousticEchoCanceler? = null
    private var noiseSuppressor: NoiseSuppressor? = null

    @Volatile
    private var muted: Boolean = false
    @Volatile
    private var running: Boolean = false

    fun setMuted(isMuted: Boolean) {
        muted = isMuted
    }

    @Suppress("DEPRECATION")
    fun setSpeakerphone(enabled: Boolean) {
        runCatching {
            audioManager?.mode = AudioManager.MODE_IN_COMMUNICATION
            audioManager?.isSpeakerphoneOn = enabled
        }
    }

    fun startRinging(incoming: Boolean) {
        stopRinging()
        ringJob = scope.launch {
            val tonePcm = if (incoming) buildIncomingRingPcm() else buildOutgoingRingbackPcm()
            val pauseMs = if (incoming) 1_400L else 2_200L
            while (isActive) {
                playOneShotTone(tonePcm, incoming)
                delay(pauseMs)
            }
        }
    }

    fun stopRinging() {
        ringJob?.cancel()
        ringJob = null
    }

    @SuppressLint("MissingPermission")
    fun startVoiceSession(speakerOn: Boolean = false, onEncodedFrame: (String) -> Unit) {
        stopRinging()
        if (running) return
        running = true

        setSpeakerphone(speakerOn)

        val minRecBuf = AudioRecord.getMinBufferSize(
            SAMPLE_RATE,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
        ).coerceAtLeast(FRAME_SAMPLES * 4)

        val minPlayBuf = AudioTrack.getMinBufferSize(
            SAMPLE_RATE,
            AudioFormat.CHANNEL_OUT_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
        ).coerceAtLeast(FRAME_SAMPLES * 4)

        val track = runCatching {
            AudioTrack.Builder()
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build(),
                )
                .setAudioFormat(
                    AudioFormat.Builder()
                        .setSampleRate(SAMPLE_RATE)
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build(),
                )
                .setBufferSizeInBytes(minPlayBuf)
                .setTransferMode(AudioTrack.MODE_STREAM)
                .build()
        }.getOrNull()
        audioTrack = track
        runCatching { track?.play() }

        val recorder = runCatching {
            AudioRecord(
                MediaRecorder.AudioSource.VOICE_COMMUNICATION,
                SAMPLE_RATE,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT,
                minRecBuf,
            )
        }.getOrNull()
        audioRecord = recorder

        if (recorder != null && recorder.state == AudioRecord.STATE_INITIALIZED) {
            runCatching {
                if (AcousticEchoCanceler.isAvailable()) {
                    echoCanceler = AcousticEchoCanceler.create(recorder.audioSessionId)?.apply { enabled = true }
                }
                if (NoiseSuppressor.isAvailable()) {
                    noiseSuppressor = NoiseSuppressor.create(recorder.audioSessionId)?.apply { enabled = true }
                }
            }
            runCatching { recorder.startRecording() }
            recordJob = scope.launch {
                val pcmBuf = ShortArray(FRAME_SAMPLES)
                val ulawBuf = ByteArray(FRAME_SAMPLES)
                while (isActive && running) {
                    val read = recorder.read(pcmBuf, 0, pcmBuf.size)
                    if (read > 0 && !muted) {
                        for (i in 0 until read) {
                            ulawBuf[i] = linearToUlaw(pcmBuf[i].toInt())
                        }
                        val encoded = Base64.encodeToString(ulawBuf, 0, read, Base64.NO_WRAP)
                        onEncodedFrame(encoded)
                    } else if (read <= 0) {
                        delay(20)
                    }
                }
            }
        }
    }

    fun playIncomingAudio(audioBase64: String) {
        if (!running) return
        val track = audioTrack ?: return
        runCatching {
            val ulaw = Base64.decode(audioBase64, Base64.DEFAULT)
            if (ulaw.isEmpty()) return
            val pcm = ShortArray(ulaw.size) { i -> ulawToLinear(ulaw[i]) }
            track.write(pcm, 0, pcm.size)
        }
    }

    @Suppress("DEPRECATION")
    fun stopAll() {
        running = false
        stopRinging()
        recordJob?.cancel()
        recordJob = null
        runCatching { echoCanceler?.release() }
        runCatching { noiseSuppressor?.release() }
        echoCanceler = null
        noiseSuppressor = null
        runCatching {
            audioRecord?.stop()
            audioRecord?.release()
        }
        audioRecord = null
        runCatching {
            audioTrack?.pause()
            audioTrack?.flush()
            audioTrack?.stop()
            audioTrack?.release()
        }
        audioTrack = null
        runCatching {
            audioManager?.isSpeakerphoneOn = false
            audioManager?.mode = AudioManager.MODE_NORMAL
        }
    }

    private fun playOneShotTone(pcm: ShortArray, incoming: Boolean) {
        val minBuf = AudioTrack.getMinBufferSize(
            RING_SAMPLE_RATE,
            AudioFormat.CHANNEL_OUT_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
        )
        val track = runCatching {
            AudioTrack.Builder()
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(
                            if (incoming) AudioAttributes.USAGE_NOTIFICATION_RINGTONE
                            else AudioAttributes.USAGE_VOICE_COMMUNICATION_SIGNALLING,
                        )
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build(),
                )
                .setAudioFormat(
                    AudioFormat.Builder()
                        .setSampleRate(RING_SAMPLE_RATE)
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build(),
                )
                .setBufferSizeInBytes(maxOf(pcm.size * 2, minBuf))
                .setTransferMode(AudioTrack.MODE_STATIC)
                .build()
        }.getOrNull() ?: return
        try {
            track.write(pcm, 0, pcm.size)
            track.play()
            Thread.sleep((pcm.size * 1000L) / RING_SAMPLE_RATE + 50L)
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
        } catch (_: Throwable) {
        } finally {
            runCatching {
                track.stop()
                track.release()
            }
        }
    }

    companion object {
        private const val SAMPLE_RATE = 8_000
        private const val FRAME_SAMPLES = 800 // 100ms chunks -> 800 bytes μ-law
        private const val RING_SAMPLE_RATE = 22_050

        // Standard ITU-T G.711 μ-law encoder (16-bit linear PCM -> 8-bit μ-law)
        private fun linearToUlaw(sampleIn: Int): Byte {
            val bias = 0x84
            val clip = 32635
            var sign = 0
            var sample = sampleIn
            if (sample < 0) {
                sample = -sample
                sign = 0x80
            }
            if (sample > clip) sample = clip
            sample += bias
            var exponent = 7
            var expMask = 0x4000
            while (exponent > 0 && (sample and expMask) == 0) {
                exponent--
                expMask = expMask shr 1
            }
            val mantissa = (sample shr (exponent + 3)) and 0x0F
            return (sign or (exponent shl 4) or mantissa).inv().toByte()
        }

        // Standard ITU-T G.711 μ-law decoder (8-bit μ-law -> 16-bit linear PCM)
        private fun ulawToLinear(ulawByte: Byte): Short {
            val ulaw = ulawByte.toInt().inv() and 0xFF
            val sign = ulaw and 0x80
            val exponent = (ulaw shr 4) and 0x07
            val mantissa = ulaw and 0x0F
            var sample = ((mantissa shl 3) + 0x84) shl exponent
            sample -= 0x84
            return (if (sign != 0) -sample else sample).coerceIn(-32768, 32767).toShort()
        }

        private fun buildIncomingRingPcm(): ShortArray {
            val samples = (RING_SAMPLE_RATE * 0.9).toInt()
            return ShortArray(samples) { i ->
                val t = i.toDouble() / RING_SAMPLE_RATE
                val burst = (t < 0.35) || (t in 0.45..0.82)
                if (!burst) 0 else {
                    val v = 0.55 * sin(2.0 * PI * 440.0 * t) + 0.45 * sin(2.0 * PI * 554.37 * t)
                    (v * Short.MAX_VALUE * 0.72).toInt().toShort()
                }
            }
        }

        private fun buildOutgoingRingbackPcm(): ShortArray {
            val samples = (RING_SAMPLE_RATE * 0.85).toInt()
            return ShortArray(samples) { i ->
                val t = i.toDouble() / RING_SAMPLE_RATE
                val v = 0.5 * sin(2.0 * PI * 425.0 * t) + 0.5 * sin(2.0 * PI * 450.0 * t)
                (v * Short.MAX_VALUE * 0.35).toInt().toShort()
            }
        }
    }
}
