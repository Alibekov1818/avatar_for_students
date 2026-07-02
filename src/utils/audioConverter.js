// ============================================================================
// audioConverter.js — КОНВЕРТАЦИЯ АУДИО В WAV
// ----------------------------------------------------------------------------
// Зачем: браузеры записывают микрофон в webm/opus или ogg, а MangiSoz STT API
// принимает WAV. Этот модуль декодирует любую запись через Web Audio API
// и вручную собирает WAV-файл (16-битный PCM).
// ============================================================================

// Главная функция: blob любого аудиоформата → blob формата WAV
export async function convertToWav(audioBlob) {
    try {
        // Web Audio API умеет декодировать почти любой аудиоформат браузера
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();

        // Читаем blob в бинарный буфер
        const arrayBuffer = await audioBlob.arrayBuffer();

        // Декодируем сжатое аудио в "сырые" сэмплы (AudioBuffer)
        const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

        // Собираем WAV-файл из сырых сэмплов
        const wavBuffer = audioBufferToWav(audioBuffer);

        const wavBlob = new Blob([wavBuffer], { type: 'audio/wav' });

        await audioContext.close();

        return wavBlob;
    } catch (error) {
        console.error('Ошибка конвертации аудио в WAV:', error);
        throw error;
    }
}

// ----------------------------------------------------------------------------
// audioBufferToWav — превращает AudioBuffer (сырые сэмплы) в бинарный WAV.
//
// WAV-файл = 44-байтный заголовок (RIFF) + данные сэмплов.
// Заголовок описывает формат: PCM, частоту дискретизации, число каналов,
// битность. Ниже он собирается вручную байт за байтом.
// ----------------------------------------------------------------------------
function audioBufferToWav(audioBuffer) {
    const numberOfChannels = audioBuffer.numberOfChannels;
    const sampleRate = audioBuffer.sampleRate;
    const format = 1;    // 1 = PCM (несжатое аудио)
    const bitDepth = 16; // 16 бит на сэмпл

    // Размер данных: сэмплы * каналы * 2 байта (16 бит)
    const length = audioBuffer.length * numberOfChannels * 2;
    const buffer = new ArrayBuffer(44 + length);
    const view = new DataView(buffer);

    // --- Пишем WAV-заголовок (44 байта) ---
    let offset = 0;

    writeString(view, offset, 'RIFF'); offset += 4;              // сигнатура RIFF
    view.setUint32(offset, 36 + length, true); offset += 4;      // размер файла - 8
    writeString(view, offset, 'WAVE'); offset += 4;              // тип RIFF
    writeString(view, offset, 'fmt '); offset += 4;              // начало блока формата
    view.setUint32(offset, 16, true); offset += 4;               // длина блока формата
    view.setUint16(offset, format, true); offset += 2;           // формат (PCM)
    view.setUint16(offset, numberOfChannels, true); offset += 2; // число каналов
    view.setUint32(offset, sampleRate, true); offset += 4;       // частота дискретизации
    view.setUint32(offset, sampleRate * numberOfChannels * bitDepth / 8, true); offset += 4; // байт/сек
    view.setUint16(offset, numberOfChannels * bitDepth / 8, true); offset += 2; // байт на "кадр"
    view.setUint16(offset, bitDepth, true); offset += 2;         // бит на сэмпл
    writeString(view, offset, 'data'); offset += 4;              // начало блока данных
    view.setUint32(offset, length, true); offset += 4;           // размер данных

    // --- Пишем сами сэмплы ---
    // Каналы в WAV чередуются: [левый, правый, левый, правый, ...]
    const channels = [];
    for (let i = 0; i < numberOfChannels; i++) {
        channels.push(audioBuffer.getChannelData(i));
    }

    let index = 44;
    for (let i = 0; i < audioBuffer.length; i++) {
        for (let channel = 0; channel < numberOfChannels; channel++) {
            // Сэмплы AudioBuffer — числа от -1 до 1; переводим в 16-битные целые
            const sample = Math.max(-1, Math.min(1, channels[channel][i]));
            view.setInt16(index, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
            index += 2;
        }
    }

    return buffer;
}

// Записывает ASCII-строку в буфер побайтово (для сигнатур 'RIFF', 'WAVE'...)
function writeString(view, offset, string) {
    for (let i = 0; i < string.length; i++) {
        view.setUint8(offset + i, string.charCodeAt(i));
    }
}
