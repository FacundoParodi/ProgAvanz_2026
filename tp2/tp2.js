// ============================================================================
// TP2 - Práctica de JavaScript: Redes de Datos
// Cada ejercicio está encerrado en un bloque { } para aislar el alcance (scope)
// de sus variables y evitar conflictos de nombres repetidos entre consignas.
// ============================================================================

// ----------------------------------------------------------------------------
// Ejercicio 1: Crear un objeto literal para un dispositivo de red
// ----------------------------------------------------------------------------
console.log("\n=== Ejercicio 1: Objeto literal de un router ===");
{
  // Objeto literal que agrupa las propiedades clave-valor de un router
  const router = {
    modelo: "Archer AX50",
    marca: "TP-Link",
    puertos: 4,
    velocidad: 3000, // en Mbps
    soportaWifi: true
  };

  console.log(router);
}

// ----------------------------------------------------------------------------
// Ejercicio 2: Array de dispositivos de red
// ----------------------------------------------------------------------------
console.log("\n=== Ejercicio 2: Array de dispositivos de red ===");
{
  // Arreglo con 5 objetos literales que representan distintos equipos de red
  const dispositivosRed = [
    { tipo: "Router", marca: "Cisco", modelo: "1941", precio: 1200 },
    { tipo: "Switch", marca: "TP-Link", modelo: "TL-SG108", precio: 150 },
    { tipo: "Firewall", marca: "Fortinet", modelo: "FortiGate 60F", precio: 950 },
    { tipo: "Access Point", marca: "Ubiquiti", modelo: "UniFi AP AC Pro", precio: 320 },
    { tipo: "Router", marca: "MikroTik", modelo: "hEX S", precio: 80 }
  ];

  console.log(dispositivosRed);
}

// ----------------------------------------------------------------------------
// Ejercicio 3: Filtrar dispositivos por marca
// ----------------------------------------------------------------------------
console.log("\n=== Ejercicio 3: Filtrar dispositivos por marca ===");
{
  const dispositivosRed = [
    { tipo: "Router", marca: "Cisco", modelo: "1941", precio: 1200 },
    { tipo: "Switch", marca: "TP-Link", modelo: "TL-SG108", precio: 150 },
    { tipo: "Firewall", marca: "Cisco", modelo: "ASA 5506-X", precio: 2500 },
    { tipo: "Access Point", marca: "Ubiquiti", modelo: "UniFi AP AC Pro", precio: 320 },
    { tipo: "Router", marca: "TP-Link", modelo: "Archer C7", precio: 180 }
  ];

  const marcaBuscada = "Cisco";

  // filter() genera un nuevo array conservando solo los dispositivos cuya marca coincide
  const dispositivosFiltrados = dispositivosRed.filter(
    dispositivo => dispositivo.marca === marcaBuscada
  );

  console.log(`Dispositivos marca ${marcaBuscada}:`, dispositivosFiltrados);
}

// ----------------------------------------------------------------------------
// Ejercicio 4: Mapear direcciones IP
// ----------------------------------------------------------------------------
console.log("\n=== Ejercicio 4: Mapear direcciones IP ===");
{
  const servidores = [
    { nombre: "Servidor Web", ip: "192.168.1.10", sistema: "Linux" },
    { nombre: "Servidor de Base de Datos", ip: "192.168.1.11", sistema: "Windows" },
    { nombre: "Servidor de Correo", ip: "192.168.1.12", sistema: "Linux" },
    { nombre: "Servidor DNS", ip: "192.168.1.13", sistema: "Linux" },
    { nombre: "Servidor de Archivos", ip: "192.168.1.14", sistema: "Windows" }
  ];

  // map() recorre cada servidor y extrae únicamente su propiedad ip en un nuevo array
  const direccionesIP = servidores.map(servidor => servidor.ip);

  console.log("Direcciones IP:", direccionesIP);
}

// ----------------------------------------------------------------------------
// Ejercicio 5: Filtrar y ordenar paquetes de datos
// ----------------------------------------------------------------------------
console.log("\n=== Ejercicio 5: Filtrar y ordenar paquetes de datos ===");
{
  const paquetesDatos = [
    { id: 1, origen: "192.168.1.5", destino: "192.168.1.10", tamaño: 1200, prioridad: 3 },
    { id: 2, origen: "192.168.1.7", destino: "192.168.1.12", tamaño: 800, prioridad: 1 },
    { id: 3, origen: "192.168.1.3", destino: "192.168.1.11", tamaño: 1500, prioridad: 5 },
    { id: 4, origen: "192.168.1.8", destino: "192.168.1.14", tamaño: 950, prioridad: 2 },
    { id: 5, origen: "192.168.1.2", destino: "192.168.1.13", tamaño: 2000, prioridad: 4 }
  ];

  // Primero se filtran los paquetes mayores a 1000 bytes y luego se ordenan por prioridad descendente
  const paquetesProcesados = paquetesDatos
    .filter(paquete => paquete.tamaño > 1000)
    .sort((a, b) => b.prioridad - a.prioridad);

  console.log("Paquetes filtrados y ordenados:", paquetesProcesados);
}

// ----------------------------------------------------------------------------
// Ejercicio 6: Calcular estadísticas de red
// ----------------------------------------------------------------------------
console.log("\n=== Ejercicio 6: Calcular estadísticas de red ===");
{
  const traficoRed = {
    "08:00": 1250, // MB transferidos
    "09:00": 1870,
    "10:00": 2100,
    "11:00": 1950,
    "12:00": 1600,
    "13:00": 1300,
    "14:00": 1700,
    "15:00": 2200,
    "16:00": 1800,
    "17:00": 1500
  };

  let totalDatos = 0;
  let horaMayorTrafico = "";
  let mayorTrafico = -1;

  // Object.entries() convierte el objeto en pares [hora, datos] para acumular el total y detectar el máximo
  for (const [hora, datos] of Object.entries(traficoRed)) {
    totalDatos += datos;

    if (datos > mayorTrafico) {
      mayorTrafico = datos;
      horaMayorTrafico = hora;
    }
  }

  console.log(`Total de datos transferidos: ${totalDatos} MB`);
  console.log(`Hora con mayor tráfico: ${horaMayorTrafico} (${mayorTrafico} MB)`);
}

// ----------------------------------------------------------------------------
// Ejercicio 7: Analizar conexiones de red
// ----------------------------------------------------------------------------
console.log("\n=== Ejercicio 7: Analizar conexiones de red ===");
{
  const conexiones = [
    { id: 1, origen: "192.168.1.5", destino: "192.168.1.10", protocolo: "HTTP" },
    { id: 2, origen: "192.168.1.7", destino: "192.168.1.12", protocolo: "FTP" },
    { id: 3, origen: "192.168.1.3", destino: "192.168.1.11", protocolo: "SSH" },
    { id: 4, origen: "192.168.1.8", destino: "192.168.1.14", protocolo: "HTTP" },
    { id: 5, origen: "192.168.1.2", destino: "192.168.1.13", protocolo: "HTTPS" },
    { id: 6, origen: "192.168.1.6", destino: "192.168.1.10", protocolo: "FTP" },
    { id: 7, origen: "192.168.1.9", destino: "192.168.1.15", protocolo: "SSH" },
    { id: 8, origen: "192.168.1.4", destino: "192.168.1.11", protocolo: "HTTP" }
  ];

  // Objeto acumulador donde cada clave es un protocolo y su valor es la cantidad de apariciones
  const conexionesPorProtocolo = {};

  // Recorre las conexiones e incrementa el contador correspondiente a cada protocolo
  for (const conexion of conexiones) {
    const protocolo = conexion.protocolo;
    conexionesPorProtocolo[protocolo] = (conexionesPorProtocolo[protocolo] || 0) + 1;
  }

  console.log("Conexiones por protocolo:", conexionesPorProtocolo);
}

// ----------------------------------------------------------------------------
// Ejercicio 8: Filtrar y transformar alertas de seguridad
// ----------------------------------------------------------------------------
console.log("\n=== Ejercicio 8: Filtrar y transformar alertas de seguridad ===");
{
  const alertasSeguridad = [
    { id: 1, tipo: "Intento de intrusión", origen: "185.22.14.9", nivel: "alto", hora: "09:15" },
    { id: 2, tipo: "Puerto escaneado", origen: "192.168.1.45", nivel: "medio", hora: "10:02" },
    { id: 3, tipo: "Ataque DDoS detectado", origen: "203.0.113.50", nivel: "alto", hora: "11:30" },
    { id: 4, tipo: "Certificado próximo a vencer", origen: "192.168.1.10", nivel: "bajo", hora: "12:00" },
    { id: 5, tipo: "Acceso fallido repetido a SSH", origen: "45.33.12.88", nivel: "alto", hora: "14:20" }
  ];

  // Filtra las alertas críticas ("alto") y las transforma en mensajes formateados para el administrador
  const mensajesAdmin = alertasSeguridad
    .filter(alerta => alerta.nivel === "alto")
    .map(
      alerta =>
        `[ALERTA ALTA - ${alerta.hora}] ${alerta.tipo} desde ${alerta.origen} (ID #${alerta.id}). Revisar de inmediato.`
    );

  console.log("Mensajes para el administrador:");
  mensajesAdmin.forEach(mensaje => console.log(mensaje));
}

// ----------------------------------------------------------------------------
// Ejercicio 9: Combinar datos de dispositivos y conexiones
// ----------------------------------------------------------------------------
console.log("\n=== Ejercicio 9: Combinar datos de dispositivos y conexiones ===");
{
  const dispositivos = [
    { id: 1, nombre: "PC-Desarrollo", ip: "192.168.1.5", tipo: "Estación de trabajo" },
    { id: 2, nombre: "PC-Marketing", ip: "192.168.1.7", tipo: "Estación de trabajo" },
    { id: 3, nombre: "Servidor-Web", ip: "192.168.1.10", tipo: "Servidor" },
    { id: 4, nombre: "Servidor-BD", ip: "192.168.1.11", tipo: "Servidor" }
  ];

  const conexionesActivas = [
    { origen: "192.168.1.5", destino: "192.168.1.10", protocolo: "HTTP", bytes: 8500 },
    { origen: "192.168.1.7", destino: "192.168.1.11", protocolo: "MySQL", bytes: 12000 },
    { origen: "192.168.1.5", destino: "192.168.1.11", protocolo: "MySQL", bytes: 9200 }
  ];

  // Recorre las conexiones activas y busca en el array de dispositivos los datos de origen y destino por IP
  const informeActividad = conexionesActivas.map(conexion => {
    const dispositivoOrigen = dispositivos.find(d => d.ip === conexion.origen);
    const dispositivoDestino = dispositivos.find(d => d.ip === conexion.destino);

    return {
      origen: dispositivoOrigen ? `${dispositivoOrigen.nombre} (${dispositivoOrigen.ip})` : conexion.origen,
      tipoOrigen: dispositivoOrigen?.tipo ?? "Desconocido",
      destino: dispositivoDestino ? `${dispositivoDestino.nombre} (${dispositivoDestino.ip})` : conexion.destino,
      tipoDestino: dispositivoDestino?.tipo ?? "Desconocido",
      protocolo: conexion.protocolo,
      bytesTransferidos: conexion.bytes
    };
  });

  console.log("Informe de actividad de red:", informeActividad);
}

// ----------------------------------------------------------------------------
// Ejercicio 10: Analizar y optimizar topología de red
// ----------------------------------------------------------------------------
console.log("\n=== Ejercicio 10: Analizar y optimizar topología de red ===");
{
  const topologiaRed = {
    nodos: [
      { id: "A", tipo: "Router", ubicacion: "Planta 1" },
      { id: "B", tipo: "Switch", ubicacion: "Planta 1" },
      { id: "C", tipo: "Switch", ubicacion: "Planta 2" },
      { id: "D", tipo: "Switch", ubicacion: "Planta 3" },
      { id: "E", tipo: "Router", ubicacion: "Planta 3" }
    ],
    conexiones: [
      { origen: "A", destino: "B", ancho_banda: 1000 },
      { origen: "A", destino: "C", ancho_banda: 1000 },
      { origen: "B", destino: "C", ancho_banda: 100 },
      { origen: "B", destino: "D", ancho_banda: 100 },
      { origen: "C", destino: "D", ancho_banda: 100 },
      { origen: "C", destino: "E", ancho_banda: 1000 },
      { origen: "D", destino: "E", ancho_banda: 1000 }
    ]
  };

  // Inicializa el contador de conexiones en 0 para cada nodo
  const conexionesPorNodo = {};
  topologiaRed.nodos.forEach(nodo => {
    conexionesPorNodo[nodo.id] = 0;
  });

  // Suma una conexión tanto al nodo de origen como al de destino de cada enlace
  topologiaRed.conexiones.forEach(conexion => {
    conexionesPorNodo[conexion.origen]++;
    conexionesPorNodo[conexion.destino]++;
  });

  // Convierte el conteo en pares [id, cantidad] y los ordena de mayor a menor cantidad
  const nodosOrdenados = Object.entries(conexionesPorNodo)
    .sort((a, b) => b[1] - a[1]);

  // Genera sugerencias para nodos sobrecargados (> 2 conexiones) y enlaces de bajo ancho de banda (<= 100 Mbps)
  const sugerencias = [];

  for (const [idNodo, cantidad] of nodosOrdenados) {
    if (cantidad > 2) {
      const infoNodo = topologiaRed.nodos.find(n => n.id === idNodo);
      sugerencias.push(
        `El nodo ${idNodo} (${infoNodo.tipo} en ${infoNodo.ubicacion}) tiene ${cantidad} conexiones: considerar aumentar su ancho de banda o balancear carga.`
      );
    }
  }

  topologiaRed.conexiones.forEach(conexion => {
    if (conexion.ancho_banda <= 100) {
      sugerencias.push(
        `El enlace ${conexion.origen} <-> ${conexion.destino} tiene solo ${conexion.ancho_banda} Mbps: evaluar actualizar a 1000 Mbps para evitar cuellos de botella.`
      );
    }
  });

  console.log("Conexiones por nodo:", conexionesPorNodo);
  console.log("Nodos ordenados por número de conexiones:", nodosOrdenados);
  console.log("Sugerencias de optimización:", sugerencias);
}
