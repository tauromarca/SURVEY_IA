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

// ============================================================
// AUTENTICACIÓN OAUTH2 ARCGIS ONLINE
// Requiere que index.html cargue el ArcGIS Maps SDK for JavaScript
// y que esté disponible el cargador AMD global require().
// ============================================================
const ARCGIS_APP_ID = "veN56Usmfu1511ak";
let autenticacionArcGIS = null;

function obtenerTokenArcGIS() {
    // Reutilizar la misma autenticación durante la sesión.
    if (autenticacionArcGIS) {
        return autenticacionArcGIS;
    }

    autenticacionArcGIS = new Promise((resolve, reject) => {
        if (typeof window.require !== "function") {
            reject(new Error(
                "No está cargado el ArcGIS Maps SDK. Verifica index.html e incluye el SDK de ArcGIS."
            ));
            return;
        }

        window.require([
            "esri/identity/OAuthInfo",
            "esri/identity/IdentityManager"
        ], (OAuthInfo, IdentityManager) => {
            try {
                const oauthInfo = new OAuthInfo({
                    appId: ARCGIS_APP_ID,
                    portalUrl: "https://www.arcgis.com",
                    popup: false
                });

                IdentityManager.registerOAuthInfos([oauthInfo]);

                // Solicita o reutiliza la credencial de ArcGIS Online.
                IdentityManager.getCredential(
                    "https://www.arcgis.com/sharing/rest"
                ).then((credential) => {
                    if (!credential || !credential.token) {
                        throw new Error("ArcGIS no entregó un token de autenticación.");
                    }
                    console.log("Autenticación ArcGIS correcta.", credential.userId || "");
                    resolve(credential.token);
                }).catch((error) => {
                    // Permitir reintentar la autenticación en una próxima ejecución.
                    autenticacionArcGIS = null;
                    reject(error);
                });
            } catch (error) {
                autenticacionArcGIS = null;
                reject(error);
            }
        }, (error) => {
            autenticacionArcGIS = null;
            reject(error);
        });
    });

    return autenticacionArcGIS;
}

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

        // ============================================================
        // GEOCODIFICACIÓN ESRI MEDIANTE OAUTH2
        // ============================================================
        let lat = null;
        let lon = null;
        let direccionEncontrada = "";
        let puntajeGeocodificacion = null;

        if (datos.direccion_mapa) {
            statusDiv.textContent =
                `🔐 Validando sesión con ArcGIS para geocodificar...`;

            try {
                // 1. Obtener token OAuth2 de ArcGIS Online.
                const tokenArcGIS = await obtenerTokenArcGIS();

                // 2. Consultar el servicio World Geocoding.
                const parametrosGeo = new URLSearchParams({
                    SingleLine: datos.direccion_mapa,
                    countryCode: "CHL",
                    maxLocations: "5",
                    outSR: "4326",
                    outFields: "Addr_type,Match_addr",
                    f: "json",
                    token: tokenArcGIS
                });

                const urlGeo =
                    "https://geocode-api.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?" +
                    parametrosGeo.toString();

                statusDiv.textContent =
                    `📍 Buscando dirección: ${datos.direccion_mapa}`;

                const resGeo = await fetch(urlGeo);

                if (!resGeo.ok) {
                    throw new Error(`Esri respondió HTTP ${resGeo.status}`);
                }

                const dataGeo = await resGeo.json();
                console.log("Respuesta de geocodificación Esri:", dataGeo);

                if (dataGeo.error) {
                    throw new Error(
                        `${dataGeo.error.message || "Error de geocodificación"} ` +
                        (dataGeo.error.details || []).join(" ")
                    );
                }

                const candidatos = Array.isArray(dataGeo.candidates)
                    ? dataGeo.candidates
                    : [];

                console.log("Candidatos Esri:", candidatos);

                // Se selecciona el candidato con mayor puntaje.
                const candidato = candidatos
                    .filter(c => c.location &&
                        Number.isFinite(c.location.x) &&
                        Number.isFinite(c.location.y))
                    .sort((a, b) => (b.score || 0) - (a.score || 0))[0];

                // Umbral inicial de coincidencia; se puede calibrar con direcciones reales.
                if (candidato && candidato.score >= 85) {
                    lon = candidato.location.x;
                    lat = candidato.location.y;
                    direccionEncontrada = candidato.address || "";
                    puntajeGeocodificacion = candidato.score;

                    console.log("Dirección encontrada:", direccionEncontrada);
                    console.log("Puntaje de coincidencia:", puntajeGeocodificacion);
                } else {
                    console.warn(
                        "No se encontró una coincidencia con puntaje >= 85.",
                        candidatos
                    );
                }
            } catch (geoError) {
                console.error(
                    "Error de autenticación o geocodificación ArcGIS:",
                    geoError
                );
                // Se conserva el flujo y Survey123 se puede abrir sin geopoint.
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
            // Survey123 geopoint: nombre de campo confirmado por el usuario.
            params.append("field:ubicacion", `${lat} ${lon}`);
        }

        const query = new URLSearchParams({
            "field:inspector": datos.inspector,
            "field:estado": datos.estado,
            "field:cantidad": datos.cantidad,
            "field:observaciones": datos.observaciones,
            "field:ubicacion": `${lat} ${lon}`
        });
        
        // Reemplazar los signos + por %20
        const querySurvey123 = query.toString().replace(/\+/g, "%20");
        
        const urlGeneradaWeb = 
            `https://survey123.arcgis.com/share/${SURVEY_ITEM_ID}?${querySurvey123}`;
        
        const urlGeneradaDesktop =
            `arcgis-survey123://?itemID=${SURVEY_ITEM_ID}&${querySurvey123}`;
        
        //const query = params.toString();

        // URL de Survey123 Web corregida.
       // urlGeneradaWeb =
       //     `https://survey123.arcgis.com/share/${SURVEY_ITEM_ID}?${query}`;

        // Apertura de Survey123 de escritorio.
        // urlGeneradaDesktop =
         //   `arcgis-survey123://?itemID=${SURVEY_ITEM_ID}&${query}`;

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
            (direccionEncontrada ? `📌 Dirección Esri: ${direccionEncontrada}\n` : "") +
            (puntajeGeocodificacion !== null ? `🎯 Coincidencia Esri: ${puntajeGeocodificacion}\n` : "") +
            `🌐 Coordenadas: ${lat !== null && lon !== null
                ? `${lat.toFixed(6)}, ${lon.toFixed(6)}`
                : "No encontradas"}`\n`; +
            📊 URL WEB: ${urlGeneradaWeb} \n` 
    

        btnWeb.style.display = "block";
        btnDesktop.style.display = "block";

    } catch (error) {
        statusDiv.textContent = "❌ Error en el proceso";
        alert("Detalle del error: " + error.message);
        console.error(error);
    }
}

btnWeb.addEventListener("click", () => {
    if (!urlGeneradaWeb) {
        status.textContent = "No existe una URL válida para Survey123 Web.";
        return;
    }

    window.open(urlGeneradaWeb, "_blank");
});

btnDesktop.addEventListener("click", () => {
    if (!urlGeneradaDesktop {
        status.textContent = "No existe una URL válida para Survey123 Escritorio.";
        return;
    }

    window.location.href = urlGeneradaDesktop;
});

