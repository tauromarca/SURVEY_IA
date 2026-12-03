const SURVEY_ITEM_ID = "c9c959a66ee34689ab83b409a99bb64d";

const apiKeyInput = document.getElementById("apiKey");
const btnToggleKey = document.getElementById("btnToggleKey");
const btnGrabar = document.getElementById("btnGrabar");
const btnWeb = document.getElementById("btnWeb");
const btnDesktop = document.getElementById("btnDesktop");
const statusDiv = document.getElementById("status");
const resultadoBox = document.getElementById("resultadoBox");

function limpiarKey(k) {
    return k.replace(/[\s\r\n\t]+/g, "").trim();
}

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

// --- RECONOCIMIENTO DE VOZ NATIVO DEL NAVEGADOR (SIN BLOQUEO CORS) ---
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition;
let grabando = false;
let textoFinal = "";
let urlGeneradaWeb = "";
let urlGeneradaDesktop = "";

if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    recognition.lang = "es-CL"; // Español de Chile
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
        let interino = "";
        for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
                textoFinal += event.results[i][0].transcript + " ";
            } else {
                interino += event.results[i][0].transcript;
            }
        }
        statusDiv.textContent = `🎙️ Escuchando: "${textoFinal + interino}"`;
    };

    recognition.onerror = (event) => {
        grabando = false;
        btnGrabar.textContent = "🎙️ Iniciar Grabación de Voz";
        btnGrabar.classList.remove("grabando");
        alert("Error de micrófono: " + event.error);
    };

    recognition.onend = async () => {
        if (grabando) {
            // Si se detuvo solo por silencio, lo reiniciamos hasta que presiones Detener
            recognition.start();
            return;
        }
        if (textoFinal.trim().length > 0) {
            const apiKey = limpiarKey(apiKeyInput.value);
            await procesarTextoConIA(textoFinal.trim(), apiKey);
        } else {
            statusDiv.textContent = "⚠️ No se detectó voz. Intenta nuevamente.";
        }
    };
} else {
    alert("Tu navegador no soporta reconocimiento de voz nativo. Usa Google Chrome o Microsoft Edge.");
}

btnGrabar.addEventListener("click", () => {
    const apiKey = limpiarKey(apiKeyInput.value);
    apiKeyInput.value = apiKey;

    if (!apiKey || !apiKey.startsWith("sk-")) {
        alert("Por favor pega una API Key válida de OpenAI (empieza con sk-...).");
        apiKeyInput.focus();
        return;
    }

    if (!grabando) {
        textoFinal = "";
        grabando = true;
        btnGrabar.textContent = "⏹️ Detener y Procesar";
        btnGrabar.classList.add("grabando");
        btnWeb.style.display = "none";
        btnDesktop.style.display = "none";
        resultadoBox.style.display = "none";
        statusDiv.textContent = "🎙️ Habla ahora...";
        recognition.start();
    } else {
        grabando = false;
        btnGrabar.textContent = "🎙️ Grabar Nuevo Reporte";
        btnGrabar.classList.remove("grabando");
        recognition.stop();
    }
});

// --- PROCESAMIENTO IA (SOLO TEXTO) + GEOCODIFICACIÓN ESRI ---
async function procesarTextoConIA(texto, apiKey) {
    try {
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

        // Geocodificación oficial de Esri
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

        // Armar parámetros URL para Survey123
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

btnWeb.addEventListener("click", () => {
    window.open(urlGeneradaWeb, "_blank");
});

btnDesktop.addEventListener("click", () => {
    window.location.href = urlGeneradaDesktop;
});
