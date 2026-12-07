// ============================================================
// Voz a Survey123 - Procesamiento con OpenAI y geocodificación Esri
// ============================================================

const SURVEY_ITEM_ID = "c9c959a66ee34689ab83b409a99bb64d";
const ARCGIS_APP_ID = "veN56Usmfu1511ak";

// Cambia a false si en tu encuesta Survey123 los códigos de regiones 1 a 9
// no llevan cero a la izquierda (ej. "5", "51", "5101" en lugar de "05", "051", "05101")
const USAR_CERO_INICIAL_CUT = true;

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
// CATÁLOGO TERRITORIAL OFICIAL COMPLETO - 346 COMUNAS DE CHILE
// Estándar CUT (SUBDERE / DEMRE - Decreto 1115)
// ============================================================
const CUT_COMUNAS = {
  "iquique": "01101",
  "alto hospicio": "01107",
  "pozo almonte": "01401",
  "camina": "01402",
  "colchane": "01403",
  "huara": "01404",
  "pica": "01405",
  "antofagasta": "02101",
  "mejillones": "02102",
  "sierra gorda": "02103",
  "taltal": "02104",
  "calama": "02201",
  "ollague": "02202",
  "san pedro de atacama": "02203",
  "tocopilla": "02301",
  "maria elena": "02302",
  "copiapo": "03101",
  "caldera": "03102",
  "tierra amarilla": "03103",
  "chanaral": "03201",
  "diego de almagro": "03202",
  "vallenar": "03301",
  "alto del carmen": "03302",
  "freirina": "03303",
  "huasco": "03304",
  "la serena": "04101",
  "coquimbo": "04102",
  "andacollo": "04103",
  "la higuera": "04104",
  "paiguano": "04105",
  "vicuna": "04106",
  "illapel": "04201",
  "canela": "04202",
  "los vilos": "04203",
  "salamanca": "04204",
  "ovalle": "04301",
  "combarbala": "04302",
  "monte patria": "04303",
  "punitaqui": "04304",
  "rio hurtado": "04305",
  "valparaiso": "05101",
  "casablanca": "05102",
  "concon": "05103",
  "juan fernandez": "05104",
  "puchuncavi": "05105",
  "quintero": "05107",
  "vina del mar": "05109",
  "isla de pascua": "05201",
  "los andes": "05301",
  "calle larga": "05302",
  "rinconada": "05303",
  "san esteban": "05304",
  "la ligua": "05401",
  "cabildo": "05402",
  "papudo": "05403",
  "petorca": "05404",
  "zapallar": "05405",
  "quillota": "05501",
  "calera": "05502",
  "hijuelas": "05503",
  "la cruz": "05504",
  "nogales": "05506",
  "san antonio": "05601",
  "algarrobo": "05602",
  "cartagena": "05603",
  "el quisco": "05604",
  "el tabo": "05605",
  "santo domingo": "05606",
  "san felipe": "05701",
  "catemu": "05702",
  "llaillay": "05703",
  "panquehue": "05704",
  "putaendo": "05705",
  "santa maria": "05706",
  "quilpue": "05801",
  "limache": "05802",
  "olmue": "05803",
  "villa alemana": "05804",
  "rancagua": "06101",
  "codegua": "06102",
  "coinco": "06103",
  "coltauco": "06104",
  "donihue": "06105",
  "graneros": "06106",
  "las cabras": "06107",
  "machali": "06108",
  "malloa": "06109",
  "mostazal": "06110",
  "olivar": "06111",
  "peumo": "06112",
  "pichidegua": "06113",
  "quinta de tilcoco": "06114",
  "rengo": "06115",
  "requinoa": "06116",
  "san vicente": "06117",
  "pichilemu": "06201",
  "la estrella": "06202",
  "litueche": "06203",
  "marchihue": "06204",
  "navidad": "06205",
  "paredones": "06206",
  "san fernando": "06301",
  "chepica": "06302",
  "chimbarongo": "06303",
  "lolol": "06304",
  "nancagua": "06305",
  "palmilla": "06306",
  "peralillo": "06307",
  "placilla": "06308",
  "pumanque": "06309",
  "santa cruz": "06310",
  "talca": "07101",
  "constitucion": "07102",
  "curepto": "07103",
  "empedrado": "07104",
  "maule": "07105",
  "pelarco": "07106",
  "pencahue": "07107",
  "rio claro": "07108",
  "san clemente": "07109",
  "san rafael": "07110",
  "cauquenes": "07201",
  "chanco": "07202",
  "pelluhue": "07203",
  "curico": "07301",
  "hualane": "07302",
  "licanten": "07303",
  "molina": "07304",
  "rauco": "07305",
  "romeral": "07306",
  "sagrada familia": "07307",
  "teno": "07308",
  "vichuquen": "07309",
  "linares": "07401",
  "colbun": "07402",
  "longavi": "07403",
  "parral": "07404",
  "retiro": "07405",
  "san javier": "07406",
  "villa alegre": "07407",
  "yerbas buenas": "07408",
  "concepcion": "08101",
  "coronel": "08102",
  "chiguayante": "08103",
  "florida": "08104",
  "hualqui": "08105",
  "lota": "08106",
  "penco": "08107",
  "san pedro de la paz": "08108",
  "santa juana": "08109",
  "talcahuano": "08110",
  "tome": "08111",
  "hualpen": "08112",
  "lebu": "08201",
  "arauco": "08202",
  "canete": "08203",
  "contulmo": "08204",
  "curanilahue": "08205",
  "los alamos": "08206",
  "tirua": "08207",
  "los angeles": "08301",
  "antuco": "08302",
  "cabrero": "08303",
  "laja": "08304",
  "mulchen": "08305",
  "nacimiento": "08306",
  "negrete": "08307",
  "quilaco": "08308",
  "quilleco": "08309",
  "san rosendo": "08310",
  "santa barbara": "08311",
  "tucapel": "08312",
  "yumbel": "08313",
  "alto biobio": "08314",
  "temuco": "09101",
  "carahue": "09102",
  "cunco": "09103",
  "curarrehue": "09104",
  "freire": "09105",
  "galvarino": "09106",
  "gorbea": "09107",
  "lautaro": "09108",
  "loncoche": "09109",
  "melipeuco": "09110",
  "nueva imperial": "09111",
  "padre las casas": "09112",
  "perquenco": "09113",
  "pitrufquen": "09114",
  "pucon": "09115",
  "saavedra": "09116",
  "teodoro schmidt": "09117",
  "tolten": "09118",
  "vilcun": "09119",
  "villarrica": "09120",
  "cholchol": "09121",
  "angol": "09201",
  "collipulli": "09202",
  "curacautin": "09203",
  "ercilla": "09204",
  "lonquimay": "09205",
  "los sauces": "09206",
  "lumaco": "09207",
  "puren": "09208",
  "renaico": "09209",
  "traiguen": "09210",
  "victoria": "09211",
  "puerto montt": "10101",
  "calbuco": "10102",
  "cochamo": "10103",
  "fresia": "10104",
  "frutillar": "10105",
  "los muermos": "10106",
  "llanquihue": "10107",
  "maullin": "10108",
  "puerto varas": "10109",
  "castro": "10201",
  "ancud": "10202",
  "chonchi": "10203",
  "curaco de velez": "10204",
  "dalcahue": "10205",
  "puqueldon": "10206",
  "queilen": "10207",
  "quellon": "10208",
  "quemchi": "10209",
  "quinchao": "10210",
  "osorno": "10301",
  "puerto octay": "10302",
  "purranque": "10303",
  "puyehue": "10304",
  "rio negro": "10305",
  "san juan de la costa": "10306",
  "san pablo": "10307",
  "chaiten": "10401",
  "futaleufu": "10402",
  "hualaihue": "10403",
  "palena": "10404",
  "coihaique": "11101",
  "lago verde": "11102",
  "aysen": "11201",
  "cisnes": "11202",
  "guaitecas": "11203",
  "cochrane": "11301",
  "ohiggins": "11302",
  "tortel": "11303",
  "chile chico": "11401",
  "rio ibanez": "11402",
  "punta arenas": "12101",
  "laguna blanca": "12102",
  "rio verde": "12103",
  "san gregorio": "12104",
  "cabo de hornos": "12201",
  "antartica": "12202",
  "porvenir": "12301",
  "primavera": "12302",
  "timaukel": "12303",
  "natales": "12401",
  "torres del paine": "12402",
  "santiago": "13101",
  "cerrillos": "13102",
  "cerro navia": "13103",
  "conchali": "13104",
  "el bosque": "13105",
  "estacion central": "13106",
  "huechuraba": "13107",
  "independencia": "13108",
  "la cisterna": "13109",
  "la florida": "13110",
  "la granja": "13111",
  "la pintana": "13112",
  "la reina": "13113",
  "las condes": "13114",
  "lo barnechea": "13115",
  "lo espejo": "13116",
  "lo prado": "13117",
  "macul": "13118",
  "maipu": "13119",
  "nunoa": "13120",
  "pedro aguirre cerda": "13121",
  "penalolen": "13122",
  "providencia": "13123",
  "pudahuel": "13124",
  "quilicura": "13125",
  "quinta normal": "13126",
  "recoleta": "13127",
  "renca": "13128",
  "san joaquin": "13129",
  "san miguel": "13130",
  "san ramon": "13131",
  "vitacura": "13132",
  "puente alto": "13201",
  "pirque": "13202",
  "san jose de maipo": "13203",
  "colina": "13301",
  "lampa": "13302",
  "tiltil": "13303",
  "san bernardo": "13401",
  "buin": "13402",
  "calera de tango": "13403",
  "paine": "13404",
  "melipilla": "13501",
  "alhue": "13502",
  "curacavi": "13503",
  "maria pinto": "13504",
  "san pedro": "13505",
  "talagante": "13601",
  "el monte": "13602",
  "isla de maipo": "13603",
  "padre hurtado": "13604",
  "penaflor": "13605",
  "valdivia": "14101",
  "corral": "14102",
  "lanco": "14103",
  "los lagos": "14104",
  "mafil": "14105",
  "mariquina": "14106",
  "paillaco": "14107",
  "panguipulli": "14108",
  "la union": "14201",
  "futrono": "14202",
  "lago ranco": "14203",
  "rio bueno": "14204",
  "arica": "15101",
  "camarones": "15102",
  "putre": "15201",
  "general lagos": "15202",
  "chillan": "16101",
  "bulnes": "16102",
  "chillan viejo": "16103",
  "el carmen": "16104",
  "pemuco": "16105",
  "pinto": "16106",
  "quillon": "16107",
  "san ignacio": "16108",
  "yungay": "16109",
  "quirihue": "16201",
  "cobquecura": "16202",
  "coelemu": "16203",
  "ninhue": "16204",
  "portezuelo": "16205",
  "ranquil": "16206",
  "treguaco": "16207",
  "san carlos": "16301",
  "coihueco": "16302",
  "niquen": "16303",
  "san fabian": "16304",
  "san nicolas": "16305"
};

const ALIAS_COMUNAS = {
  "coyhaique": "coihaique",
  "aisen": "aysen",
  "paihuano": "paiguano",
  "til til": "tiltil",
  "llay llay": "llaillay",
  "puerto natales": "natales",
  "la calera": "calera",
  "san francisco de mostazal": "mostazal",
  "san vicente de tagua tagua": "san vicente",
  "santiago centro": "santiago",
  "caleta tortel": "tortel",
  "villa ohiggins": "ohiggins",
  "puerto williams": "cabo de hornos",
  "rapa nui": "isla de pascua",
  "marchigue": "marchihue"
};

function normalizarTexto(txt) {
  return (txt || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function obtenerCodigosTerritoriales(nombreComuna, conCeroInicial = USAR_CERO_INICIAL_CUT) {
  let clave = normalizarTexto(nombreComuna);
  if (!clave) return null;

  clave = clave.replace(/^(comuna de |comuna |ciudad de |municipalidad de )/, "").trim();

  if (ALIAS_COMUNAS[clave]) {
    clave = ALIAS_COMUNAS[clave];
  }

  let cutComuna = CUT_COMUNAS[clave];

  if (!cutComuna) {
    const todasLasClaves = Object.keys(CUT_COMUNAS).sort((a, b) => b.length - a.length);
    const encontrada = todasLasClaves.find(
      k => clave === k || clave.endsWith(" " + k) || clave.startsWith(k + " ")
    );
    if (encontrada) {
      cutComuna = CUT_COMUNAS[encontrada];
    }
  }

  if (!cutComuna) return null;

  const cutRegion = cutComuna.slice(0, 2);
  const cutProvincia = cutComuna.slice(0, 3);

  return {
    region: conCeroInicial ? cutRegion : String(Number(cutRegion)),
    provincia: conCeroInicial ? cutProvincia : String(Number(cutProvincia)),
    comuna: conCeroInicial ? cutComuna : String(Number(cutComuna))
  };
}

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
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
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
    statusDiv.textContent = `🎙️ Escuchando: "${textoFinal + interino}"`;
  };

  recognition.onerror = (event) => {
    grabando = false;
    btnGrabar.textContent = "🎙️ Iniciar Grabación de Voz";
    btnGrabar.classList.remove("grabando");
    statusDiv.textContent = `❌ Error de reconocimiento: ${event.error}`;
  };

  recognition.onend = async () => {
    if (grabando) {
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
      statusDiv.textContent = "⚠️ No se detectó voz. Intenta nuevamente.";
    }
  };
} else {
  btnGrabar.disabled = true;
  statusDiv.textContent = "⚠️ Este navegador no soporta reconocimiento de voz. Utiliza Chrome o Edge.";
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
    statusDiv.textContent = `✅ Sesión ArcGIS activa (${credencial.userId || "conectado"}). Listo para grabar.`;
  } catch (error) {
    console.error("Error de autenticación inicial con ArcGIS:", error);
    statusDiv.textContent = `❌ Error de autenticación ArcGIS: ${error.message}`;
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
              content: `Eres un asistente experto en geografía de Chile para ArcGIS Survey123. Extrae los datos del texto dictado y devuelve exclusivamente un objeto JSON válido con estas claves:
- "comuna_nombre": nombre oficial de la comuna de Chile mencionada en el dictado o deducida de la dirección (ej. "Lampa", "El Bosque", "Camarones", "Viña del Mar"), o null si no es posible determinarla.
- "inspector": nombre del inspector como string o null
- "rut_inspector": rut del inspector como string o null, ejemplo: si se dicta "9605694 raya K", devolver "9605694-K"
- "estado": estrictamente "bueno", "regular", "malo" o null
- "cantidad": número entero o null
- "observaciones": string con detalles y número de departamento/oficina si aplica
- "direccion_mapa": string solo con Calle, Número y Comuna, por ejemplo "Carmen 110, Santiago, Chile", o null.
No inventes datos que no estén en el dictado.`
            },
            {
              role: "user",
              content: texto
            }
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

    // Resolver códigos oficiales desde el catálogo territorial CUT
    const territorio = obtenerCodigosTerritoriales(datos.comuna_nombre);
    const codRegion = territorio ? territorio.region : null;
    const codProvincia = territorio ? territorio.provincia : null;
    const codComuna = territorio ? territorio.comuna : null;

    // ============================================================
    // GEOCODIFICACIÓN ESRI USANDO TOKEN FIJO DE SESIÓN
    // ============================================================
    let lat = null;
    let lon = null;
    let direccionEncontrada = "";
    let puntajeGeocodificacion = null;

    if (datos.direccion_mapa) {
      try {
        const tokenArcGIS = await obtenerTokenFijoArcGIS();

        const parametrosGeo = new URLSearchParams({
          SingleLine: datos.direccion_mapa,
          countryCode: "CHL",
          maxLocations: "5",
          outSR: "4326",
          outFields: "Addr_type,Match_addr",
          f: "json",
          token: tokenArcGIS
        });

        const urlGeo = "https://geocode-api.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?" + parametrosGeo.toString();

        statusDiv.textContent = `📍 Buscando dirección: ${datos.direccion_mapa}`;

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

        const candidatos = Array.isArray(dataGeo.candidates) ? dataGeo.candidates : [];
        console.log("Candidatos Esri:", candidatos);

        const candidato = candidatos
          .filter(c => c.location && Number.isFinite(c.location.x) && Number.isFinite(c.location.y))
          .sort((a, b) => (b.score || 0) - (a.score || 0))[0];

        if (candidato && candidato.score >= 85) {
          lon = candidato.location.x;
          lat = candidato.location.y;
          direccionEncontrada = candidato.address || "";
          puntajeGeocodificacion = candidato.score;
          console.log("Dirección encontrada:", direccionEncontrada);
          console.log("Puntaje de coincidencia:", puntajeGeocodificacion);
        } else {
          console.warn("No se encontró una coincidencia con puntaje >= 85.", candidatos);
        }
      } catch (geoError) {
        console.error("Error de geocodificación ArcGIS:", geoError);
      }
    }

 // ============================================================
// GENERAR PARÁMETROS SURVEY123
// ============================================================

  const params = new URLSearchParams();
  
  // Datos del inspector
  if (datos.inspector) {
      params.append("field:inspector", datos.inspector);
  }
  
  if (datos.rut_inspector) {
      params.append("field:rut_inspector", datos.rut_inspector);
  }
  
  // Datos territoriales
  if (datos.codigo_region) {
      params.append("field:codigo_region", datos.codigo_region);
  }
  
  if (datos.codigo_provincia) {
      params.append("field:codigo_provincia", datos.codigo_provincia);
  }
  
  if (datos.codigo_comuna) {
      params.append("field:codigo_comuna", datos.codigo_comuna);
  }
  
  // Datos de inspección
  if (datos.estado) {
      params.append("field:estado", datos.estado);
  }
  
  if (datos.cantidad !== null && datos.cantidad !== undefined) {
      params.append("field:cantidad", datos.cantidad);
  }
  
  if (datos.observaciones) {
      params.append("field:observaciones", datos.observaciones);
  }
  
  // Geopoint para Survey123 Web
  if (lat !== null && lon !== null) {
      params.append("field:ubicacion", `${lat} ${lon}`);
  }
  
  // ============================================================
  // PRIMERO: CONSTRUIR QUERY SURVEY123
  // ============================================================
  
  const querySurvey123 = params.toString().replace(/\+/g, "%20");
  
  // ============================================================
  // SEGUNDO: GENERAR URL SURVEY123 WEB
  // ============================================================
  
  urlGeneradaWeb =
      `https://survey123.arcgis.com/share/${SURVEY_ITEM_ID}?${querySurvey123}`;
  
  // ============================================================
  // TERCERO: GENERAR URL SURVEY123 ESCRITORIO
  // ============================================================
  
  const paramsDesktop = new URLSearchParams();
  
  for (const [clave, valor] of params.entries()) {
  
      if (clave !== "field:ubicacion") {
          paramsDesktop.append(clave, valor);
      }
  }
  
  // Ubicación inicial del mapa de escritorio
  if (lat !== null && lon !== null) {
      paramsDesktop.append("center", `${lat},${lon}`);
  }
  
  urlGeneradaDesktop =
      `arcgis-survey123://?itemID=${SURVEY_ITEM_ID}&${paramsDesktop.toString()}`; 
 //     urlGeneradaWeb = `https://survey123.arcgis.com/share/${SURVEY_ITEM_ID}?${querySurvey123}`;
 //     urlGeneradaDesktop = `arcgis-survey123://?itemID=${SURVEY_ITEM_ID}&${querySurvey123}`;

    statusDiv.textContent = "✅ Procesamiento completado. Elige dónde abrir el formulario.";
    resultadoBox.style.display = "block";
    resultadoBox.textContent =
      `🗣️ Texto transcrito:\n"${texto}"\n\n` +
      `👤 Inspector: ${datos.inspector || "-"}\n` +
      `🆔 RUT Inspector: ${datos.rut_inspector || "-"}\n` +
      `🗺️ Región: ${codRegion || "-"}\n` +
      `🏛️ Provincia: ${codProvincia || "-"}\n` +
      `🏘️ Comuna: ${datos.comuna_nombre || "-"} (${codComuna || "-"})\n` +
      `📋 Estado: ${datos.estado || "-"}\n` +
      `🔢 Cantidad: ${datos.cantidad ?? "-"}\n` +
      `📝 Observaciones: ${datos.observaciones || "-"}\n` +
      `📍 Dirección mapa: ${datos.direccion_mapa || "-"}\n` +
      (direccionEncontrada ? `📌 Dirección Esri: ${direccionEncontrada}\n` : "") +
      (puntajeGeocodificacion !== null ? `🎯 Coincidencia Esri: ${puntajeGeocodificacion}\n` : "") +
      `🌐 Coordenadas: ${lat !== null && lon !== null ? `${lat.toFixed(6)}, ${lon.toFixed(6)}` : "No encontradas"}\n` +
      `📊 URL WEB: ${urlGeneradaWeb}\n`;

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
