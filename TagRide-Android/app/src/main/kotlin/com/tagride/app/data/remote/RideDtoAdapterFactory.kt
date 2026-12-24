package com.tagride.app.data.remote

import com.google.gson.Gson
import com.google.gson.TypeAdapter
import com.google.gson.TypeAdapterFactory
import com.google.gson.stream.JsonReader
import com.google.gson.stream.JsonToken
import com.google.gson.stream.JsonWriter
import com.google.gson.reflect.TypeToken

/**
 * Handles Mongo/Postgres reference fields that the API may return either as a
 * populated JSON object ({ "_id": "...", ... }) OR as a bare string ID ("5a4459...").
 * Prevents Gson JsonSyntaxException ("Expected BEGIN_OBJECT but was STRING") on
 * RideDto, UserDto, and DriverDto fields across create/cancel/profile responses.
 */
class RideDtoAdapterFactory : TypeAdapterFactory {
    override fun <T : Any?> create(
        gson: Gson,
        type: TypeToken<T>,
    ): TypeAdapter<T>? {
        val raw = type.rawType
        if (raw != RideDto::class.java && raw != UserDto::class.java && raw != DriverDto::class.java) {
            return null
        }

        val delegate = gson.getDelegateAdapter(this, type)
        return object : TypeAdapter<T>() {
            override fun read(reader: JsonReader): T? {
                if (reader.peek() == JsonToken.STRING || reader.peek() == JsonToken.NUMBER) {
                    val id = reader.nextString()
                    @Suppress("UNCHECKED_CAST")
                    return when (raw) {
                        RideDto::class.java -> RideDto(id = id, status = "") as T
                        UserDto::class.java -> UserDto(id = id) as T
                        DriverDto::class.java -> DriverDto(id = id) as T
                        else -> null
                    }
                }
                return delegate.read(reader)
            }

            override fun write(writer: JsonWriter, value: T?) {
                delegate.write(writer, value)
            }
        }.nullSafe()
    }
}
