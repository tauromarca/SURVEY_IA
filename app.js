const SURVEY_ITEM_ID = "c9c959a66ee34689ab83b409a99bb64d";

const btnGrabar = document.getElementById("btnGrabar");
const btnEnviar = document.getElementById("btnEnviar");
const btnWeb = document.getElementById("btnWeb");
const statusDiv = document.getElementById("status");
const resultadoBox = document.getElementById("resultadoBox");
const apiKeyInput = document.getElementById("apiKey");

// Función para eliminar espacios, saltos de línea y caracteres invisibles al pegar en Android
function limpiarApiKey(clave) {
    return clave.replace(/[\s\r\n\t]+/g, "").trim();
}

apiKeyInput.value = limpiarApiKey(localStorage.getItem("openai_api_key") || "");
apiKeyInput.addEventListener("input", () => {
    const limpia = limpiarApiKey(apiKeyInput.value);
    localStorage.setItem("openai_api_key", limpia);
});

let mediaRecorder;
let audioChunks = [];
let estaGrabando = false;
let urlAppMovil = "";
let urlWeb = "";

// --- 1. CONTROL DE GRABACIÓN DE VOZ ---
btnGrabar.addEventListener("click", async () => {
    const apiKey = limpiarApiKey(apiKeyInput.value);
    apiKeyInput.value = apiKey; // Refleja la clave limpia en pantalla

    if (!apiKey || !apiKey.startsWith("sk-")) {
        alert("Por favor pega una API Key válida de OpenAI (debe empezar por sk-).");
        return;
    }

    if (!estaGrabando) {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            
            // Detectar el formato de audio nativo soportado por este Android
            let mimeType = "audio/webm";
            let extension = "webm";
            if (MediaRecorder.isTypeSupported("audio/mp4")) {
                mimeType = "audio/mp4";
                extension = "mp4";
            } else if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
                mimeType = "audio/webm;codecs=opus";
                extension = "webm";
            }

            mediaRecorder = new MediaRecorder(stream, { mimeType });
            audioChunks = [];

            mediaRecorder.ondataavailable = event => {
                if (event.data && event.data.size > 0) audioChunks.push(event.data);
            };

            mediaRecorder.onstop = async () => {
                const audioBlob = new Blob(audioChunks, { type: mimeType });
                await procesarFlujoCompleto(audioBlob, extension, apiKey);
            };

            mediaRecorder.start();
            estaGrabando = true;
            btnGrabar.textContent = "⏹️ Detener y Procesar";
            btnGrabar.classList.add("grabando");
            btnEnviar.style.display = "none";
            btnWeb.style.display = "none";
            resultadoBox.style.display = "none";
            statusDiv.textContent = "🎙️ Grabando... Dicta tu reporte ahora.";
        } catch (err) {
            alert("Error de micrófono: " + err.message);
        }
    } else {
        mediaRecorder.stop();
        mediaRecorder.stream.getTracks().forEach(track => track.stop());
        estaGrabando = false;
        btnGrabar.textContent = "🎙️ Grabar Nuevo Reporte";
        btnGrabar.classList.remove("grabando");
    }
});

// --- 2. FLUJO DE IA Y GEOCODIFICACIÓN ---
async function procesarFlujoCompleto(audioBlob, extension, apiKey) {
    try {
        // PASO A: Transcribir con Whisper
        statusDiv.textContent = "🔄 Transcribiendo voz...";
        const formData = new FormData();
        formData.append("file", audioBlob, `grabacion.${extension}`);
        formData.append("model", "whisper-1");
        formData.append("language", "es");

        const respWhisper = await fetch("https://openai.com", {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${apiKey}`
            },
            body: formData
        });

        if (!respWhisper.ok) {
            const errTexto = await respWhisper.text();
            throw new Error(`Whisper (${respWhisper.status}): ${errTexto}`);
        }

        const dataWhisper = await respWhisper.json();
        const textoTranscrito = dataWhisper.text;

        // PASO B: Extraer campos estructurados con GPT-4o-mini
        statusDiv.textContent = "🧠 Extrayendo campos y dirección...";
        const respGPT = await fetch("https://openai.com", {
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
                        content: `Eres un asistente para ArcGIS Survey123 en Chile. Extrae los datos del texto y devuelve un JSON con estas claves exactas:
                        - "inspector": string o null
                        - "estado": estrictamente "bueno", "regular", "malo" o null
                        - "cantidad": número entero o null
                        - "observaciones": string (detalles y número de depto/oficina si aplica)
                        - "direccion_mapa": string solo con Calle, Número y Comuna (ej: "Carmen 110, Santiago, Chile") o null`
                    },
                    { role: "user", content: textoTranscrito }
                ]
            })
        });

        if (!respGPT.ok) {
            const errTexto = await respGPT.text();
            throw new Error(`GPT (${respGPT.status}): ${errTexto}`);
        }

        const dataGPT = await respGPT.json();
        const datos = JSON.parse(dataGPT.choices[0].message.content);

        // PASO C: Geocodificar con Esri World Geocoder
        let lat = null, lon = null;
        if (datos.direccion_mapa) {
            statusDiv.textContent = `📍 Ubicando '${datos.direccion_mapa}' en mapa...`;
            const urlGeo = `https://arcgis.com{encodeURIComponent(datos.direccion_mapa)}&countryCode=CHL&maxLocations=1&outSR=4326&f=json`;
            const respGeo = await fetch(urlGeo);
            const dataGeo = await respGeo.json();
            if (dataGeo.candidates && dataGeo.candidates.length > 0) {
                lon = dataGeo.candidates[0].location.x;
                lat = dataGeo.candidates[0].location.y;
            }
        }

        // PASO D: Construir URLs de Survey123
        const params = new URLSearchParams();
        if (datos.inspector) params.append("field:inspector", datos.inspector);
        if (datos.estado) params.append("field:estado", datos.estado);
        if (datos.cantidad !== null) params.append("field:cantidad", datos.cantidad);
        if (datos.observaciones) params.append("field:observaciones", datos.observaciones);
        
        if (lat !== null && lon !== null) {
            params.append("field:ubicacion", `${lat} ${lon}`);
            params.append("center", `${lat},${lon}`);
            params.append("zoom", "18");
        }

        const queryString = params.toString();
        urlAppMovil = `arcgis-survey123://?itemID=${SURVEY_ITEM_ID}&${queryString}`;
        urlWeb = `https://arcgis.com{SURVEY_ITEM_ID}?${queryString}`;

        statusDiv.textContent = "✅ ¡Listo para enviar a Survey123!";
        resultadoBox.style.display = "block";
        resultadoBox.textContent = 
            `🗣️ Dictado: "${textoTranscrito}"\n\n` +
            `👤 Inspector: ${datos.inspector || "-"}\n` +
            `📊 Estado: ${datos.estado || "-"}\n` +
            `🔢 Cantidad: ${datos.cantidad ?? "-"}\n` +
            `📝 Obs: ${datos.observaciones || "-"}\n` +
            `📍 Coordenadas: ${lat ? `${lat.toFixed(5)}, ${lon.toFixed(5)}` : "No encontrada"}`;

        btnEnviar.style.display = "block";
        btnWeb.style.display = "block";

    } catch (error) {
        statusDiv.textContent = "❌ Error al procesar";
        alert("Detalle del error: " + error.message);
    }
}

// --- 3. BOTONES DE ENVÍO AL FORMULARIO ---
btnEnviar.addEventListener("click", () => {
    window.location.href = urlAppMovil;
});

btnWeb.addEventListener("click", () => {
    window.open(urlWeb, "_blank");
});
