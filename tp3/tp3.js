// ============================================================================
// TP3 - Práctica de JavaScript (Programación Avanzada)
// ============================================================================

// ----------------------------------------------------------------------------
// 1) Suma de números únicos
// Recibe un array y devuelve la suma de sus números finitos sin repetir.
// ----------------------------------------------------------------------------
function sumUnique(nums) {
  // Set guarda automáticamente valores sin duplicados
  const uniqueNums = new Set();

  for (const item of nums) {
    // Number.isFinite valida que sea tipo number (sin convertir strings) y descarta NaN/Infinity
    if (Number.isFinite(item)) {
      uniqueNums.add(item);
    }
  }

  let total = 0;
  for (const num of uniqueNums) {
    total += num;
  }

  return total;
}

// ----------------------------------------------------------------------------
// 2) Seleccionar propiedades
// Devuelve un nuevo objeto únicamente con las claves indicadas que existan en obj.
// No muta el objeto original.
// ----------------------------------------------------------------------------
function pick(obj, keys) {
  const result = {};

  for (const key of keys) {
    // Verificamos propiedad propia (conserva valores falsy como 0/false e ignora prototipo)
    if (Object.prototype.hasOwnProperty.call(obj, key)) {
      result[key] = obj[key];
    }
  }

  return result;
}

// ----------------------------------------------------------------------------
// 3) Agrupar por clave o función
// Agrupa los elementos de una lista según el nombre de una propiedad o una función.
// Devuelve un objeto plano sin mutar la lista original.
// ----------------------------------------------------------------------------
function groupBy(list, keyOrFn) {
  // Unificamos ambos casos en una función que obtiene la clave de cada elemento
  const getKey =
    typeof keyOrFn === 'function' ? keyOrFn : (item) => item[keyOrFn];

  const grouped = {};

  for (const item of list) {
    const key = getKey(item);
    // Creamos el array del grupo solo si todavía no existe como propiedad propia
    if (!Object.prototype.hasOwnProperty.call(grouped, key)) {
      grouped[key] = [];
    }
    grouped[key].push(item);
  }

  return grouped;
}

// ----------------------------------------------------------------------------
// 4) Ordenar por múltiples campos
// Ordena una copia de la lista aplicando reglas { key, dir } en orden de prioridad.
// No muta el array original.
// ----------------------------------------------------------------------------
function sortByMany(list, specs) {
  // Clonamos con spread [...] porque .sort() muta el array original
  return [...list].sort((a, b) => {
    // Recorremos las reglas en orden; si empatan en una, pasa a la siguiente
    for (const { key, dir = 'asc' } of specs) {
      const valA = a[key];
      const valB = b[key];

      if (valA === valB) continue;

      let comparison;
      if (typeof valA === 'string' && typeof valB === 'string') {
        // localeCompare compara strings respetando orden alfabético
        comparison = valA.localeCompare(valB);
      } else {
        comparison = valA < valB ? -1 : 1;
      }

      // Invertimos el signo cuando la dirección es descendente
      return dir === 'desc' ? -comparison : comparison;
    }

    return 0; // Empate en todos los criterios
  });
}

// ----------------------------------------------------------------------------
// 5) deepEqual (objetos/arrays simples)
// Compara profundamente primitivos, arrays y objetos planos.
// ----------------------------------------------------------------------------
function deepEqual(a, b) {
  // Caso base: primitivos iguales o misma referencia en memoria
  if (a === b) return true;
  // Caso especial: en JS NaN === NaN es false
  if (Number.isNaN(a) && Number.isNaN(b)) return true;

  // Descartamos null (typeof null === 'object') y primitivos distintos
  if (
    a === null ||
    b === null ||
    typeof a !== 'object' ||
    typeof b !== 'object'
  ) {
    return false;
  }

  // Un array nunca es igual a un objeto plano
  const isArrayA = Array.isArray(a);
  const isArrayB = Array.isArray(b);
  if (isArrayA !== isArrayB) return false;

  // Comparación recursiva de arrays elemento por elemento
  if (isArrayA) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }

  // Comparación de objetos planos: misma cantidad y mismo conjunto de claves
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;

  for (const key of keysA) {
    // Verificamos que b tenga la clave (evita falsos positivos con undefined)
    if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
    if (!deepEqual(a[key], b[key])) return false;
  }

  return true;
}

// ----------------------------------------------------------------------------
// 6) Validador de paréntesis
// Verifica si (), [] y {} están balanceados y bien anidados usando una pila.
// ----------------------------------------------------------------------------
function isBalanced(s) {
  const stack = [];
  const closingToOpening = {
    ')': '(',
    ']': '[',
    '}': '{',
  };
  const openings = new Set(['(', '[', '{']);

  for (const char of s) {
    if (openings.has(char)) {
      // Apilamos cada apertura para verificar luego en orden LIFO
      stack.push(char);
    } else if (char in closingToOpening) {
      // Al encontrar un cierre, el último abierto debe ser su pareja exacta
      if (stack.length === 0 || stack.pop() !== closingToOpening[char]) {
        return false;
      }
    }
  }

  // Si la pila queda vacía, todas las aperturas se cerraron correctamente
  return stack.length === 0;
}

// ----------------------------------------------------------------------------
// 7) Frecuencia de palabras
// Devuelve un Map con la cantidad de apariciones de cada palabra (sin puntuación básica).
// ----------------------------------------------------------------------------
function wordFreq(text) {
  const freq = new Map();
  // Pasamos a minúsculas, reemplazamos puntuación por espacio y quitamos extremos
  const cleaned = text.toLowerCase().replace(/[,.:;!?]/g, ' ').trim();

  // Evitamos que "".split(/\s+/) devuelva [""] y cuente una palabra vacía
  if (cleaned === '') return freq;

  // Separamos por uno o más espacios consecutivos
  const words = cleaned.split(/\s+/);
  for (const word of words) {
    freq.set(word, (freq.get(word) || 0) + 1);
  }

  return freq;
}

// ----------------------------------------------------------------------------
// 9) Debounce
// Devuelve una función que retrasa la ejecución de fn hasta que pasen delay ms
// desde la última invocación, preservando this y los argumentos.
// ----------------------------------------------------------------------------
function debounce(fn, delay) {
  // Closure: persiste el ID del último timer entre llamadas
  let timerId;

  // Usamos function (no arrow) para capturar el `this` dinámico de cada llamada
  return function (...args) {
    // Cancelamos la ejecución pendiente anterior antes de programar una nueva
    clearTimeout(timerId);
    // La arrow hereda el `this` del wrapper y lo reenvía a fn con apply
    timerId = setTimeout(() => {
      fn.apply(this, args);
    }, delay);
  };
}

// ----------------------------------------------------------------------------
// 10) Asincronismo: withTimeout + allSettledLite
// ----------------------------------------------------------------------------

// A) Rechaza con Error('Timeout') si la promesa no se resuelve dentro de ms.
function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    // Dispara el rechazo si la promesa no terminó antes de ms
    const timerId = setTimeout(() => {
      reject(new Error('Timeout'));
    }, ms);

    // Promise.resolve normaliza por si pasan un valor que no sea promesa
    // Limpiamos el timer al terminar para no dejarlo colgado en memoria
    Promise.resolve(promise)
      .then((value) => {
        clearTimeout(timerId);
        resolve(value);
      })
      .catch((error) => {
        clearTimeout(timerId);
        reject(error);
      });
  });
}

// B) Espera a que todas las promesas terminen (cumplidas o rechazadas) sin usar Promise.allSettled.
function allSettledLite(promises) {
  // Envolvemos cada promesa para que nunca rechace y devuelva su objeto de estado
  const wrapped = Array.from(promises, (p) =>
    Promise.resolve(p).then(
      (value) => ({ status: 'fulfilled', value }),
      (reason) => ({ status: 'rejected', reason })
    )
  );

  // Como ninguna rechaza, Promise.all espera a todas y conserva el orden original
  return Promise.all(wrapped);
}

// ============================================================================
// Pruebas rápidas de verificación
// ============================================================================
async function runTests() {
  console.log('--- 1) sumUnique ---');
  console.log(sumUnique([1, 2, 2, 3])); // 6
  console.log(sumUnique([1, '2', 2, 3, 'a', NaN, Infinity])); // 6

  console.log('\n--- 2) pick ---');
  const origObj = { a: 1, b: 2, c: 3 };
  console.log(pick(origObj, ['a', 'c', 'z'])); // { a: 1, c: 3 }
  console.log('Original intacto:', origObj);

  console.log('\n--- 3) groupBy ---');
  console.log(groupBy([{ t: 'a' }, { t: 'b' }, { t: 'a' }], 't'));
  console.log(groupBy([6, 7, 8, 9], (n) => (n % 2 ? 'impar' : 'par')));

  console.log('\n--- 4) sortByMany ---');
  const users = [
    { lastName: 'Perez', age: 25 },
    { lastName: 'Gomez', age: 30 },
    { lastName: 'Perez', age: 40 },
  ];
  console.log(
    sortByMany(users, [
      { key: 'lastName', dir: 'asc' },
      { key: 'age', dir: 'desc' },
    ])
  );
  console.log('Original intacto:', users);

  console.log('\n--- 5) deepEqual ---');
  console.log(deepEqual({ x: [1, 2] }, { x: [1, 2] })); // true
  console.log(deepEqual({ x: 1 }, { x: '1' })); // false
  console.log(deepEqual(null, {})); // false

  console.log('\n--- 6) isBalanced ---');
  console.log(isBalanced('([]{})')); // true
  console.log(isBalanced('(]')); // false
  console.log(isBalanced('([)]')); // false

  console.log('\n--- 7) wordFreq ---');
  console.log(wordFreq('Hola, hola! chau.')); // Map(2) { 'hola' => 2, 'chau' => 1 }

  console.log('\n--- 9) debounce ---');
  const obj = {
    prefix: 'Buscando:',
    search: debounce(function (q) {
      console.log(this.prefix, q);
    }, 100),
  };
  obj.search('j');
  obj.search('ja');
  obj.search('javascript'); // Solo debe ejecutarse esta

  console.log('\n--- 10) withTimeout & allSettledLite ---');
  const fast = new Promise((res) => setTimeout(() => res('OK rápido'), 50));
  const slow = new Promise((res) => setTimeout(() => res('OK lento'), 250));

  console.log('withTimeout rápido:', await withTimeout(fast, 150));
  try {
    await withTimeout(slow, 100);
  } catch (err) {
    console.log('withTimeout lento:', err.message); // Timeout
  }

  const settled = await allSettledLite([
    Promise.resolve(42),
    Promise.reject('falló'),
    'valor directo',
  ]);
  console.log('allSettledLite:', settled);
}

if (require.main === module) {
  runTests();
}

module.exports = {
  sumUnique,
  pick,
  groupBy,
  sortByMany,
  deepEqual,
  isBalanced,
  wordFreq,
  debounce,
  withTimeout,
  allSettledLite,
};
