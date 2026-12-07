// ============================================================
// Voz a Survey123 - Procesamiento con OpenAI y geocodificación Esri
// ============================================================

const SURVEY_ITEM_ID = "c9c959a66ee34689ab83b409a99bb64d";
const ARCGIS_APP_ID = "veN56Usmfu1511ak";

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

// ============================================================
// AUTENTICACIÓN OAUTH2 ARCGIS ONLINE (AL INICIO Y FIJA)
// Requiere que index.html cargue el ArcGIS Maps SDK for JavaScript
// y que esté disponible el cargador AMD global require().
// ============================================================
let credencialArcGIS = null;
let promesaAuthArcGIS = null;

function iniciarSesionArcGIS() {
    if (promesaAuthArcGIS) {
        return promesaAuthArcGIS;
    }

    promesaAuthArcGIS = new Promise((resolve, reject) => {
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

                // Verifica si ya hay sesión activa (ej. tras redirección OAuth); si no, inicia sesión.
                IdentityManager.checkSignInStatus("https://www.arcgis.com/sharing/rest")
                    .catch(() => {
                        return IdentityManager.getCredential("https://www.arcgis.com/sharing/rest");
                    })
                    .then((credential) => {
                        if (!credential || !credential.token) {
                            throw new Error("ArcGIS no entregó un token de autenticación.");
                        }
                        credencialArcGIS = credential;
                        console.log("Autenticación ArcGIS fija iniciada:", credential.userId || "");
                        resolve(credential);
                    })
                    .catch((error) => {
                        promesaAuthArcGIS = null;
                        credencialArcGIS = null;
                        reject(error);
                    });
            } catch (error) {
                promesaAuthArcGIS = null;
                credencialArcGIS = null;
                reject(error);
            }
        }, (error) => {
            promesaAuthArcGIS = null;
            credencialArcGIS = null;
            reject(error);
        });
    });

    return promesaAuthArcGIS;
}

// Reutiliza la credencial fija durante toda la ejecución (y renueva solo si expira).
async function obtenerTokenFijoArcGIS() {
    if (credencialArcGIS && credencialArcGIS.token && Date.now() < credencialArcGIS.expires) {
        return credencialArcGIS.token;
    }
    const credencial = await iniciarSesionArcGIS();
    return credencial.token;
}

// ============================================================
// RECONOCIMIENTO DE VOZ NATIVO DEL NAVEGADOR
// ============================================================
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

// Ejecutar autenticación ArcGIS inmediatamente al cargar el programa
window.addEventListener("DOMContentLoaded", async () => {
    btnGrabar.disabled = true;
    statusDiv.textContent = "🔐 Autenticando con ArcGIS Online...";

    try {
        const credencial = await iniciarSesionArcGIS();
        if (SpeechRecognition) {
            btnGrabar.disabled = false;
        }
        statusDiv.textContent =
            `✅ Sesión ArcGIS activa (${credencial.userId || "conectado"}). Listo para grabar.`;
    } catch (error) {
        console.error("Error de autenticación inicial con ArcGIS:", error);
        statusDiv.textContent =
            `❌ Error de autenticación ArcGIS: ${error.message}`;
    }
});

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

// ============================================================
// LLAMADA A OPENAI Y GEOCODIFICACIÓN ESRI
// ============================================================
async function procesarTextoConIA(texto, apiKey) {
    try {
        statusDiv.textContent = "🧠 Extrayendo campos para Survey123...";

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
- Eres experto geografo chileno con conocimientos en geografia de Chile, la informacion de regiones, provicias y comunas se obtienen del sitio SUBDERE
- "comuna": string que debes obtener el codigo de la comuna de Chile que se obtienen del nombre de la comuna, ejemplo comuna lampa le pertene el codigo 13302
- "region": string que debes obtener el codigo region de Chile que pertenece la comuna, esto es, si la comuna es El Bosque su codigo de region es 13  
" "provincia": string que debes obtener el codigo de provincia de Chile que pertenece la comuna, esto es, si la comuna es camarones su codigo de provincia es 151  
- "inspector": nombre del inspector como string o null
- "rut_inspector": rut del inspector como string o null, ejemplo, se se escribe 9605694 raya K , entonces su traducción es 9605694-K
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
        // GEOCODIFICACIÓN ESRI USANDO TOKEN FIJO DE SESIÓN
        // ============================================================
        let lat = null;
        let lon = null;
        let direccionEncontrada = "";
        let puntajeGeocodificacion = null;

        if (datos.direccion_mapa) {
            try {
                // 1. Obtener el token fijo de la sesión iniciada al principio.
                const tokenArcGIS = await obtenerTokenFijoArcGIS();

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
                    "Error de geocodificación ArcGIS:",
                    geoError
                );
            }
        }

        // Parámetros para Survey123 (solo incluye campos con valor).
        const params = new URLSearchParams();

        if (datos.inspector) {
            params.append("field:inspector", datos.inspector);
        }
        if (datos.rut_inspector) {
            params.append("field:rut_inspector", datos.rut_inspector);
        }
        if (datos.region) {
            params.append("field:region", datos.region);
        }
        if (datos.provincia) {
            params.append("field:codigo_provincia", datos.provincia);
        }
        if (datos.comuna) {
            params.append("field:codigo_comuna", datos.comuna);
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
        }

        // Reemplazar los signos + por %20
        const querySurvey123 = params.toString().replace(/\+/g, "%20");

        urlGeneradaWeb =
            `https://survey123.arcgis.com/share/${SURVEY_ITEM_ID}?${querySurvey123}`;

        urlGeneradaDesktop =
            `arcgis-survey123://?itemID=${SURVEY_ITEM_ID}&${querySurvey123}`;

        statusDiv.textContent =
            "✅ Procesamiento completado. Elige dónde abrir el formulario.";

        resultadoBox.style.display = "block";
        resultadoBox.textContent =
            `🗣️ Texto transcrito:\n"${texto}"\n\n` +
            `👤 Inspector: ${datos.inspector || "-"}\n` +
            `📊 Region: ${datos.region || "-"}\n` +
            `📊 Comuna: ${datos.comuna || "-"}\n` +
            `🔢 Cantidad: ${datos.cantidad ?? "-"}\n` +
            `📝 Observaciones: ${datos.observaciones || "-"}\n` +
            `📍 Dirección mapa: ${datos.direccion_mapa || "-"}\n` +
            (direccionEncontrada ? `📌 Dirección Esri: ${direccionEncontrada}\n` : "") +
            (puntajeGeocodificacion !== null ? `🎯 Coincidencia Esri: ${puntajeGeocodificacion}\n` : "") +
            `🌐 Coordenadas: ${lat !== null && lon !== null
                ? `${lat.toFixed(6)}, ${lon.toFixed(6)}`
                : "No encontradas"}\n` +
            `📊 URL WEB: ${urlGeneradaWeb} \n`;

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
        statusDiv.textContent = "No existe una URL válida para Survey123 Web.";
        return;
    }
    window.open(urlGeneradaWeb, "_blank");
});

btnDesktop.addEventListener("click", () => {
    if (!urlGeneradaDesktop) {
        statusDiv.textContent = "No existe una URL válida para Survey123 Escritorio.";
        return;
    }
    window.location.href = urlGeneradaDesktop;
});
