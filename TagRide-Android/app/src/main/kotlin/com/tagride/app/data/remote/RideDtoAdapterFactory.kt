package com.tagride.app.data.remote

import com.google.gson.Gson
import com.google.gson.TypeAdapter
import com.google.gson.TypeAdapterFactory
import com.google.gson.stream.JsonReader
import com.google.gson.stream.JsonToken
import com.google.gson.stream.JsonWriter
import com.google.gson.reflect.TypeToken

class RideDtoAdapterFactory : TypeAdapterFactory {
    override fun <T : Any?> create(
        gson: Gson,
        type: TypeToken<T>,
    ): TypeAdapter<T>? {
        if (type.rawType != RideDto::class.java) return null

        val delegate = gson.getDelegateAdapter(this, type)
        return object : TypeAdapter<T>() {
            override fun read(reader: JsonReader): T? {
                if (reader.peek() == JsonToken.STRING || reader.peek() == JsonToken.NUMBER) {
                    @Suppress("UNCHECKED_CAST")
                    return RideDto(id = reader.nextString()) as T
                }
                return delegate.read(reader)
            }

            override fun write(writer: JsonWriter, value: T?) {
                delegate.write(writer, value)
            }
        }.nullSafe()
    }
}
