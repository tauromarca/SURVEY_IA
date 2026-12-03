const SURVEY_ITEM_ID = "c9c959a66ee34689ab83b409a99bb64d";

const apiKeyInput = document.getElementById("apiKey");
const btnToggleKey = document.getElementById("btnToggleKey");
const btnGrabar = document.getElementById("btnGrabar");
const btnWeb = document.getElementById("btnWeb");
const btnDesktop = document.getElementById("btnDesktop");
const statusDiv = document.getElementById("status");
const resultadoBox = document.getElementById("resultadoBox");

// --- GESTIÓN DE API KEY VISIBLE / OCULTA ---
function limpiarKey(k) {
    return k.replace(/[\s\r\n\t]+/g, "").trim();
}

// Cargar clave guardada si existe (visible por defecto para verificar que esté bien pegada)
apiKeyInput.value = limpiarKey(localStorage.getItem("openai_api_key_pc") || "");

apiKeyInput.addEventListener("input", () => {
    localStorage.setItem("openai_api_key_pc", limpiarKey(apiKeyInput.value));
});

btnToggleKey.addEventListener("click", () => {
    if (apiKeyInput.type === "text") {
        apiKeyInput.type = "password";
        btnToggleKey.textContent = "👁️ Ver";
    } else {
        apiKeyInput.type = "text";
        btnToggleKey.textContent = "🙈 Ocultar";
    }
});

// --- GRABACIÓN DE AUDIO ---
let mediaRecorder;
let audioChunks = [];
let grabando = false;
let urlGeneradaWeb = "";
let urlGeneradaDesktop = "";

btnGrabar.addEventListener("click", async () => {
    const apiKey = limpiarKey(apiKeyInput.value);
    apiKeyInput.value = apiKey;

    if (!apiKey || !apiKey.startsWith("sk-")) {
        alert("Por favor pega una API Key válida de OpenAI (debe empezar por sk-...).");
        apiKeyInput.focus();
        return;
    }

    if (!grabando) {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            
            // Detección automática del formato de audio soportado por el navegador
            let mimeType = "audio/webm";
            let extension = "webm";
            if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
                mimeType = "audio/webm;codecs=opus";
                extension = "webm";
            } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
                mimeType = "audio/mp4";
                extension = "mp4";
            }

            mediaRecorder = new MediaRecorder(stream, { mimeType });
            audioChunks = [];

            mediaRecorder.ondataavailable = e => {
                if (e.data && e.data.size > 0) audioChunks.push(e.data);
            };

            mediaRecorder.onstop = async () => {
                const audioBlob = new Blob(audioChunks, { type: mimeType });
                await procesarAudio(audioBlob, extension, apiKey);
            };

            mediaRecorder.start();
            grabando = true;
            btnGrabar.textContent = "⏹️ Detener Grabación y Procesar";
            btnGrabar.classList.add("grabando");
            btnWeb.style.display = "none";
            btnDesktop.style.display = "none";
            resultadoBox.style.display = "none";
            statusDiv.textContent = "🎙️ Grabando... Habla al micrófono.";
        } catch (err) {
            alert("No se pudo acceder al micrófono: " + err.message);
        }
    } else {
        mediaRecorder.stop();
        mediaRecorder.stream.getTracks().forEach(t => t.stop());
        grabando = false;
        btnGrabar.textContent = "🎙️ Grabar Nuevo Reporte";
        btnGrabar.classList.remove("grabando");
    }
});

// --- PROCESAMIENTO IA + GEOCODIFICACIÓN ESRI ---
async function procesarAudio(audioBlob, extension, apiKey) {
    try {
        // 1. Transcribir con Whisper
        statusDiv.textContent = "🔄 Transcribiendo voz a texto...";
        const formData = new FormData();
        formData.append("file", audioBlob, `grabacion.${extension}`);
        formData.append("model", "whisper-1");
        formData.append("language", "es");

        const resWhisper = await fetch("https://openai.com", {
            method: "POST",
            headers: { "Authorization": `Bearer ${apiKey}` },
            body: formData
        });

        if (!resWhisper.ok) {
            const errTxt = await resWhisper.text();
            throw new Error(`OpenAI Whisper (${resWhisper.status}): ${errTxt}`);
        }

        const dataWhisper = await resWhisper.json();
        const texto = dataWhisper.text;

        // 2. Extraer campos con GPT-4o-mini
        statusDiv.textContent = "🧠 Extrayendo campos para Survey123...";
        const resGPT = await fetch("https://openai.com", {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${apiKey}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: "gpt-4o-mini",
                response_format: { type: "json_object" },
                messages: [
                    {
                        role: "system",
                        content: `Eres un asistente para ArcGIS Survey123 en Chile. Extrae los datos del texto dictado y devuelve estrictamente un JSON con estas claves:
                        - "inspector": string o null
                        - "estado": estrictamente "bueno", "regular", "malo" o null
                        - "cantidad": número entero o null
                        - "observaciones": string (detalles y número de departamento/oficina si aplica)
                        - "direccion_mapa": string solo con Calle, Número y Comuna (ej: "Carmen 110, Santiago, Chile") o null`
                    },
                    { role: "user", content: texto }
                ]
            })
        });

        if (!resGPT.ok) {
            const errTxt = await resGPT.text();
            throw new Error(`OpenAI GPT (${resGPT.status}): ${errTxt}`);
        }

        const dataGPT = await resGPT.json();
        const datos = JSON.parse(dataGPT.choices[0].message.content);

        // 3. Geocodificación oficial de Esri
        let lat = null, lon = null;
        if (datos.direccion_mapa) {
            statusDiv.textContent = `📍 Geocodificando '${datos.direccion_mapa}' en Esri...`;
            const urlGeo = `https://arcgis.com{encodeURIComponent(datos.direccion_mapa)}&countryCode=CHL&maxLocations=1&outSR=4326&f=json`;
            const resGeo = await fetch(urlGeo);
            const dataGeo = await resGeo.json();
            if (dataGeo.candidates && dataGeo.candidates.length > 0) {
                lon = dataGeo.candidates[0].location.x;
                lat = dataGeo.candidates[0].location.y;
            }
        }

        // 4. Armar parámetros URL para Survey123
        const params = new URLSearchParams();
        if (datos.inspector) params.append("field:inspector", datos.inspector);
        if (datos.estado) params.append("field:estado", datos.estado);
        if (datos.cantidad !== null) params.append("field:cantidad", datos.cantidad);
        if (datos.observaciones) params.append("field:observaciones", datos.observaciones);

        if (lat !== null && lon !== null) {
            params.append("field:ubicacion", `${lat} ${lon}`);
            params.append("zoom", "18");
        }

        const query = params.toString();
        urlGeneradaWeb = `https://arcgis.com{SURVEY_ITEM_ID}?${query}`;
        urlGeneradaDesktop = `arcgis-survey123://?itemID=${SURVEY_ITEM_ID}&${query}`;

        // Mostrar resultados y habilitar botones
        statusDiv.textContent = "✅ ¡Traducción completada! Elige dónde abrir:";
        resultadoBox.style.display = "block";
        resultadoBox.textContent =
            `🗣️ Texto transcrito:\n"${texto}"\n\n` +
            `👤 Inspector: ${datos.inspector || "-"}\n` +
            `📊 Estado: ${datos.estado || "-"}\n` +
            `🔢 Cantidad: ${datos.cantidad ?? "-"}\n` +
            `📝 Observaciones: ${datos.observaciones || "-"}\n` +
            `📍 Dirección mapa: ${datos.direccion_mapa || "-"}\n` +
            `🌐 Coordenadas: ${lat ? `${lat.toFixed(6)}, ${lon.toFixed(6)}` : "No encontradas"}`;

        btnWeb.style.display = "block";
        btnDesktop.style.display = "block";

    } catch (error) {
        statusDiv.textContent = "❌ Error en el proceso";
        alert("Detalle del error: " + error.message);
        console.error(error);
    }
}

// --- ACCIONES DE ENVÍO ---
btnWeb.addEventListener("click", () => {
    window.open(urlGeneradaWeb, "_blank");
});

btnDesktop.addEventListener("click", () => {
    window.location.href = urlGeneradaDesktop;
});
