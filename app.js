// ============================================================
// Voz a Survey123 - Procesamiento con OpenAI y geocodificación Esri
// ============================================================

const SURVEY_ITEM_ID = "c9c959a66ee34689ab83b409a99bb64d";

const apiKeyInput = document.getElementById("apiKey");
const btnToggleKey = document.getElementById("btnToggleKey");
const btnGrabar = document.getElementById("btnGrabar");
const btnWeb = document.getElementById("btnWeb");
const btnDesktop = document.getElementById("btnDesktop");
const statusDiv = document.getElementById("status");
const resultadoBox = document.getElementById("resultadoBox");

function limpiarKey(k) {
    return (k || "").replace(/[\s\r\n\t]+/g, "").trim();
}

// Recuperar la clave guardada localmente en este navegador.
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

// Reconocimiento de voz nativo del navegador.
const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

let recognition = null;
let grabando = false;
let textoFinal = "";
let urlGeneradaWeb = "";
let urlGeneradaDesktop = "";

if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    recognition.lang = "es-CL";
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
        let interino = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
            const resultado = event.results[i];

            if (resultado.isFinal) {
                textoFinal += resultado[0].transcript + " ";
            } else {
                interino += resultado[0].transcript;
            }
        }

        statusDiv.textContent =
            `🎙️ Escuchando: "${textoFinal + interino}"`;
    };

    recognition.onerror = (event) => {
        grabando = false;
        btnGrabar.textContent = "🎙️ Iniciar Grabación de Voz";
        btnGrabar.classList.remove("grabando");
        statusDiv.textContent = `❌ Error de reconocimiento: ${event.error}`;
    };

    recognition.onend = async () => {
        if (grabando) {
            // Chrome/Edge pueden finalizar el reconocimiento después de una pausa.
            try {
                recognition.start();
            } catch (e) {
                console.warn("No fue posible reiniciar el reconocimiento:", e);
            }
            return;
        }

        if (textoFinal.trim().length > 0) {
            await procesarTextoConIA(
                textoFinal.trim(),
                limpiarKey(apiKeyInput.value)
            );
        } else {
            statusDiv.textContent =
                "⚠️ No se detectó voz. Intenta nuevamente.";
        }
    };
} else {
    btnGrabar.disabled = true;
    statusDiv.textContent =
        "⚠️ Este navegador no soporta reconocimiento de voz. Utiliza Chrome o Edge.";
}

btnGrabar.addEventListener("click", () => {
    if (!recognition) {
        alert("El navegador no soporta reconocimiento de voz. Utiliza Chrome o Edge.");
        return;
    }

    const apiKey = limpiarKey(apiKeyInput.value);
    apiKeyInput.value = apiKey;

    if (!apiKey || !apiKey.startsWith("sk-")) {
        alert("Ingresa una API Key válida de OpenAI (comienza con sk-...).");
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

        try {
            recognition.start();
        } catch (error) {
            grabando = false;
            btnGrabar.textContent = "🎙️ Iniciar Grabación de Voz";
            btnGrabar.classList.remove("grabando");
            alert("No se pudo iniciar el micrófono: " + error.message);
        }
    } else {
        grabando = false;
        btnGrabar.textContent = "🎙️ Grabar Nuevo Reporte";
        btnGrabar.classList.remove("grabando");
        recognition.stop();
    }
});

// Llamada a OpenAI y geocodificación Esri.
async function procesarTextoConIA(texto, apiKey) {
    try {
        statusDiv.textContent = "🧠 Extrayendo campos para Survey123...";

        // Endpoint correcto de la API de OpenAI.
        const resGPT = await fetch(
            "https://api.openai.com/v1/chat/completions",
            {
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
                            content: `Eres un asistente para ArcGIS Survey123 en Chile.
Extrae los datos del texto dictado y devuelve exclusivamente un objeto JSON válido
con estas claves:
- "inspector": nombre del inspector como string o null
- "estado": estrictamente "bueno", "regular", "malo" o null
- "cantidad": número entero o null
- "observaciones": string con detalles y número de departamento/oficina si aplica
- "direccion_mapa": string solo con Calle, Número y Comuna, por ejemplo
  "Carmen 110, Santiago, Chile", o null.
No inventes datos que no estén en el dictado.`
                        },
                        { role: "user", content: texto }
                    ]
                })
            }
        );

        if (!resGPT.ok) {
            const errTxt = await resGPT.text();
            throw new Error(`OpenAI (${resGPT.status}): ${errTxt}`);
        }

        const dataGPT = await resGPT.json();
        const contenido = dataGPT?.choices?.[0]?.message?.content;

        if (!contenido) {
            throw new Error("OpenAI no devolvió contenido en la respuesta.");
        }

        const datos = JSON.parse(contenido);

        // Geocodificación de Esri. Si no se obtiene coordenada, el formulario
        // igualmente se puede abrir sin completar el campo de ubicación.
        let lat = null;
        let lon = null;

        if (datos.direccion_mapa) {
            statusDiv.textContent =
                `📍 Geocodificando "${datos.direccion_mapa}" en Esri...`;

            const urlGeo =
                "https://geocode-api.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?" +
                `SingleLine=${encodeURIComponent(datos.direccion_mapa)}` +
                "&countryCode=CHL&maxLocations=1&outSR=4326&f=json";

            try {
                const resGeo = await fetch(urlGeo);

                if (!resGeo.ok) {
                    throw new Error(`Esri respondió HTTP ${resGeo.status}`);
                }

                const dataGeo = await resGeo.json();

                if (dataGeo.error) {
                    throw new Error(
                        dataGeo.error.message || "Error del servicio de geocodificación."
                    );
                }

                if (dataGeo.candidates && dataGeo.candidates.length > 0) {
                    lon = dataGeo.candidates[0].location.x;
                    lat = dataGeo.candidates[0].location.y;
                }
            } catch (geoError) {
                console.warn("No se pudo geocodificar la dirección:", geoError);
                // No detenemos el flujo: Survey123 se abre sin coordenadas.
            }
        }

        // Parámetros para Survey123.
        const params = new URLSearchParams();

        if (datos.inspector) {
            params.append("field:inspector", datos.inspector);
        }
        if (datos.estado) {
            params.append("field:estado", datos.estado);
        }
        if (datos.cantidad !== null && datos.cantidad !== undefined) {
            params.append("field:cantidad", datos.cantidad);
        }
        if (datos.observaciones) {
            params.append("field:observaciones", datos.observaciones);
        }

        if (lat !== null && lon !== null) {
            params.append("field:ubicacion", `${lat} ${lon}`);
            params.append("zoom", "18");
        }

        const query = params.toString();

        // URL de Survey123 Web corregida.
        urlGeneradaWeb =
            `https://survey123.arcgis.com/share/${SURVEY_ITEM_ID}?${query}`;

        // Apertura de Survey123 de escritorio.
        urlGeneradaDesktop =
            `arcgis-survey123://?itemID=${SURVEY_ITEM_ID}&${query}`;

        statusDiv.textContent =
            "✅ Procesamiento completado. Elige dónde abrir el formulario.";

        resultadoBox.style.display = "block";
        resultadoBox.textContent =
            `🗣️ Texto transcrito:\n"${texto}"\n\n` +
            `👤 Inspector: ${datos.inspector || "-"}\n` +
            `📊 Estado: ${datos.estado || "-"}\n` +
            `🔢 Cantidad: ${datos.cantidad ?? "-"}\n` +
            `📝 Observaciones: ${datos.observaciones || "-"}\n` +
            `📍 Dirección mapa: ${datos.direccion_mapa || "-"}\n` +
            `🌐 Coordenadas: ${lat !== null && lon !== null
                ? `${lat.toFixed(6)}, ${lon.toFixed(6)}`
                : "No encontradas"}`;

        btnWeb.style.display = "block";
        btnDesktop.style.display = "block";

    } catch (error) {
        statusDiv.textContent = "❌ Error en el proceso";
        alert("Detalle del error: " + error.message);
        console.error(error);
    }
}

btnWeb.addEventListener("click", () => {
    if (urlGeneradaWeb) {
        window.open(urlGeneradaWeb, "_blank", "noopener");
    }
});

btnDesktop.addEventListener("click", () => {
    if (urlGeneradaDesktop) {
        window.location.href = urlGeneradaDesktop;
    }
});
