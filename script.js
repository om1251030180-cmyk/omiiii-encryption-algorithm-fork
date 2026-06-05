const fieldList = document.getElementById('fieldList');
const addRowBtn = document.getElementById('addRowBtn');
const encryptBtn = document.getElementById('encryptBtn');
const showLocationBtn = document.getElementById('showLocationBtn');
const outputArea = document.getElementById('outputArea');
const hiddenFolderBadge = document.getElementById('hiddenFolderBadge');
const clearBtn = document.getElementById('clearBtn');

let hiddenFolderCreated = false;
const hiddenFolderName = '.secure-sync';
const PERMUTATION_SIZE = 210;
const DEFAULT_PERMUTATION_SEED = 'OMIIII_SUPER_INTELLIGENT_ENCRYPTION_SYSTEM_2026_V1';
const ZSTD_MODULE_URL = 'https://esm.sh/@bokuweb/zstd-wasm@0.0.27';
const ZSTD_WASM_URL = 'https://esm.sh/@bokuweb/zstd-wasm@0.0.27/es2022/zstd.wasm';
let zstdModulePromise = null;

function loadVirtualFS() {
  try {
    const raw = localStorage.getItem('virtualFS');
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

function saveVirtualFS(fs) {
  try {
    localStorage.setItem('virtualFS', JSON.stringify(fs));
  } catch (e) {
    // ignore
  }
}

function ensureHiddenFolder() {
  const fs = loadVirtualFS();
  if (!fs[hiddenFolderName]) fs[hiddenFolderName] = {};
  saveVirtualFS(fs);
  hiddenFolderCreated = true;
  if (hiddenFolderBadge) hiddenFolderBadge.textContent = `Hidden folder: ${hiddenFolderName}`;
}

function encodePairIdToNumber(pairId) {
  if (!pairId || pairId.length !== 2) return pairId;
  const first = pairId[0].toLowerCase().charCodeAt(0) - 97;
  const second = pairId[1].toLowerCase().charCodeAt(0) - 97;
  if (first < 0 || first >= 26 || second < 0 || second >= 26) return pairId;
  return (first * 26 + second).toString().padStart(3, '0');
}

function normalizePairKey(pairId) {
  return encodePairIdToNumber(pairId);
}

function createFileInPair(pairId, fieldName, insertPosition, fullBits, metadataString, metadataDetails) {
  ensureHiddenFolder();
  const fs = loadVirtualFS();
  const folder = fs[hiddenFolderName];
  const folderKey = normalizePairKey(pairId);
  if (!folder[folderKey]) folder[folderKey] = [];

  const encodedPair = folderKey;
  const indexCode = insertPosition.toString().padStart(2, '0');
  const filename = `${encodedPair}${indexCode}X${metadataString}.omiiii`;
  const file = {
    filename,
    pairId: encodedPair,
    field: fieldName,
    insertPosition,
    fullBits,
    metadata: metadataString,
    metadataDetails,
    createdAt: new Date().toISOString(),
  };
  folder[folderKey].push(file);
  saveVirtualFS(fs);
  return file;
}

function deleteFilesForPair(pairId) {
  const fs = loadVirtualFS();
  const folderKey = normalizePairKey(pairId);
  if (fs[hiddenFolderName] && fs[hiddenFolderName][folderKey]) {
    delete fs[hiddenFolderName][folderKey];
    saveVirtualFS(fs);
  }
}

function deleteFilesForPairField(pairId, fieldName) {
  const fs = loadVirtualFS();
  const folderKey = normalizePairKey(pairId);
  if (!fs[hiddenFolderName] || !fs[hiddenFolderName][folderKey]) return;
  fs[hiddenFolderName][folderKey] = fs[hiddenFolderName][folderKey].filter((f) => f.field !== fieldName);
  if (fs[hiddenFolderName][folderKey].length === 0) delete fs[hiddenFolderName][folderKey];
  saveVirtualFS(fs);
}

function getFilesListText() {
  const fs = loadVirtualFS();
  const folder = fs[hiddenFolderName] || {};
  const lines = ['--- Virtual .secure-sync contents ---'];
  Object.keys(folder).forEach((pairId) => {
    lines.push(`${pairId.toUpperCase()} /`);
    folder[pairId].forEach((f) => {
      lines.push(`  - ${f.filename}  (${f.createdAt})`);
    });
  });
  lines.push('------------------------------------');
  return lines.join('\n');
}

let changeLog = [];
function loadChangeLog() {
  try {
    const raw = localStorage.getItem('changeLog');
    changeLog = raw ? JSON.parse(raw) : [];
  } catch (e) {
    changeLog = [];
  }
}

function saveChangeLog() {
  try {
    localStorage.setItem('changeLog', JSON.stringify(changeLog));
  } catch (e) {
    // ignore
  }
}

loadChangeLog();

function to8BitBinary(byte) {
  return byte.toString(2).padStart(8, '0');
}

function getRandomBitString(length) {
  return Array.from({ length }, () => (Math.random() > 0.5 ? '1' : '0')).join('');
}

function deltaEncodePositions(positions) {
  if (positions.length === 0) return [];
  const deltas = [];
  let previous = 0;
  positions.forEach((pos, index) => {
    const delta = index === 0 ? pos : pos - previous;
    deltas.push(delta.toString().padStart(2, '0'));
    previous = pos;
  });
  return deltas;
}

function buildPositionsMetadata(bitString) {
  const zeros = [];
  const ones = [];
  for (let i = 0; i < bitString.length; i += 1) {
    if (bitString[i] === '0') {
      zeros.push(i.toString().padStart(2, '0'));
    } else {
      ones.push(i.toString().padStart(2, '0'));
    }
  }
  const zeroCount = zeros.length.toString().padStart(2, '0');
  const oneCount = ones.length.toString().padStart(2, '0');
  const zeroDeltas = deltaEncodePositions(zeros.map((pos) => parseInt(pos, 10)));
  const oneDeltas = deltaEncodePositions(ones.map((pos) => parseInt(pos, 10)));
  return {
    metadata: `${zeroCount}${oneCount}${zeroDeltas.join('')}${oneDeltas.join('')}`,
    zeroCount,
    oneCount,
    zeros,
    ones,
    zeroDeltas,
    oneDeltas,
  };
}

function build100BitPayload(inputChar) {
  const binary = inputChar ? to8BitBinary(inputChar.charCodeAt(0)) : '00000000';
  const fillerBits = getRandomBitString(92);
  const insertPosition = Math.floor(Math.random() * 93);
  const fullBits = fillerBits.slice(0, insertPosition) + binary + fillerBits.slice(insertPosition);
  return { binary, fillerBits, insertPosition, fullBits };
}

function getChangeInfo(previous, current) {
  let changeType = 'no change';
  let changedChar = 'N/A';
  let changedByte = 0;
  let binary = '00000000';

  if (previous === current) {
    return { changeType, changedChar, changedByte, binary };
  }

  const commonLength = Math.min(previous.length, current.length);
  let diffIndex = 0;
  while (diffIndex < commonLength && previous[diffIndex] === current[diffIndex]) {
    diffIndex += 1;
  }

  if (current.length > previous.length) {
    changeType = 'insertion';
    changedChar = current[diffIndex] || current[current.length - 1] || '';
  } else if (current.length < previous.length) {
    changeType = 'deletion';
    changedChar = previous[diffIndex] || previous[previous.length - 1] || '';
  } else {
    changeType = 'update';
    changedChar = current[diffIndex] || current[current.length - 1] || '';
  }

  if (changedChar) {
    changedByte = changedChar.charCodeAt(0);
    binary = to8BitBinary(changedByte);
  }

  return { changeType, changedChar, changedByte, binary };
}

function renderProcessOutput(details) {
  const base = [
    `Hidden folder: ${details.hiddenFolder}`,
    `Pair ID: ${details.pairId}`,
    `Field changed: ${details.fieldName}`,
    `Change type: ${details.changeType}`,
    `Previous value: ${details.previousValue}`,
    `Current value: ${details.currentValue}`,
    `Changed char: ${details.changedChar}`,
    `Changed byte (decimal): ${details.changedByte}`,
    `Binary code (8 bits): ${details.binaryCode}`,
    `92-bit filler: ${details.fillerBits}`,
    `Insert position: ${details.insertPosition}`,
    `Final 100-bit mix: ${details.finalBits}`,
    `Header metadata: ${details.metadata}`,
  ];
  if (details.metadataDetails) {
    base.push(`Zero count: ${details.metadataDetails.zeroCount}`);
    base.push(`One count: ${details.metadataDetails.oneCount}`);
    base.push(`Zero positions: ${details.metadataDetails.zeros.join(', ') || '(none)'}`);
    base.push(`Zero delta positions: ${details.metadataDetails.zeroDeltas.join(', ') || '(none)'}`);
    base.push(`One positions: ${details.metadataDetails.ones.join(', ') || '(none)'}`);
    base.push(`One delta positions: ${details.metadataDetails.oneDeltas.join(', ') || '(none)'}`);
  }

  const logLines = ['--- Change Log (most recent last) ---'];
  if (changeLog.length === 0) {
    logLines.push('(no changes yet)');
  } else {
    changeLog.forEach((e, idx) => {
      logLines.push(`${idx + 1}. [${e.time}] Pair ${e.pair.toUpperCase()} - ${e.field} - ${e.type} - char:'${e.char}'`);
      logLines.push(`    prev: "${e.prev}"`);
      logLines.push(`    cur : "${e.cur}"`);
      if (e.file) logLines.push(`    file: ${e.file.filename}`);
    });
  }
  logLines.push('------------------------------------');

  const filesText = getFilesListText();
  outputArea.textContent = base.join('\n') + '\n\n' + logLines.join('\n') + '\n\n' + filesText;
}

function regenerateCodesForField(pairId, fieldName, fieldContent, previousValue) {
  // Regenerate codes for all characters in the current field content
  const chars = fieldContent.split('');
  let sequenceIndex = 0;

  // If this is a Value field, we need to account for Type characters first
  if (fieldName === 'Value') {
    const row = Array.from(fieldList.children)[0]; // Find the row for this pair
    if (row) {
      const inputs = row.querySelectorAll('input');
      const typeVal = inputs[0].value.trim();
      sequenceIndex = typeVal.length + 1; // +1 for colon
    }
  }

  chars.forEach((char, idx) => {
    sequenceIndex++;
    const charBinary = to8BitBinary(char.charCodeAt(0));
    const fillerBits = getRandomBitString(92);
    const insertPosition = Math.floor(Math.random() * 93);
    const fullBits = fillerBits.slice(0, insertPosition) + charBinary + fillerBits.slice(insertPosition);
    const metadataDetails = buildPositionsMetadata(fullBits);
    
    createFileInPair(pairId, fieldName, insertPosition, fullBits, metadataDetails.metadata, metadataDetails);
    changeLog.push({ 
      time: new Date().toLocaleString(), 
      pair: pairId, 
      field: fieldName, 
      type: 'regenerated', 
      char, 
      sequenceIndex,
      prev: previousValue, 
      cur: fieldContent
    });
  });
  saveChangeLog();
}

function handleFieldInput(row, fieldName, input) {
  const previousValue = input.dataset.prevValue || '';
  const currentValue = input.value;

  if (previousValue === currentValue) {
    return;
  }

  input.dataset.prevValue = currentValue;
  
  const rowIndex = Array.from(fieldList.children).indexOf(row);
  const pairId = getPairId(rowIndex);
  const inputs = row.querySelectorAll('input');
  const typeVal = inputs[0].value.trim();
  const valueVal = inputs[1].value.trim();

  // Delete old files for this field
  deleteFilesForPairField(pairId, fieldName);

  if (!hiddenFolderCreated) {
    hiddenFolderCreated = true;
    try {
      localStorage.setItem('hiddenFolderCreated', 'true');
      localStorage.setItem('hiddenFolderName', hiddenFolderName);
    } catch (e) {
      // ignore
    }
  }

  if (fieldName === 'Value' && typeVal === '' && currentValue.trim() !== '') {
    alert('Please fill the Type field before typing a Value.');
    input.value = '';
    input.dataset.prevValue = '';
    inputs[0].focus();
    return;
  }

  if (fieldName === 'Type' && currentValue.trim() === '' && valueVal !== '') {
    alert('Type was cleared. Value and colon files are removed because Type is required before Value.');
    inputs[1].value = '';
    inputs[1].dataset.prevValue = '';
    deleteFilesForPairField(pairId, 'Value');
    deleteFilesForPairField(pairId, 'Colon');
    changeLog.push({ time: new Date().toLocaleString(), pair: pairId, field: 'Type', type: 'cleared', prev: previousValue, cur: '' });
    saveChangeLog();
    if (hiddenFolderBadge) hiddenFolderBadge.textContent = `Hidden folder: ${hiddenFolderCreated ? hiddenFolderName : 'not created'}`;
    return;
  }

  // Regenerate codes for the current field content (if not empty)
  if (currentValue.trim() !== '') {
    regenerateCodesForField(pairId, fieldName, currentValue, previousValue);
  }

  if (hiddenFolderBadge) hiddenFolderBadge.textContent = `Hidden folder: ${hiddenFolderCreated ? hiddenFolderName : 'not created'}`;
}

function getPairId(index) {
  const first = String.fromCharCode(97 + Math.floor(index / 26));
  const second = String.fromCharCode(97 + (index % 26));
  return `${first}${second}`;
}

function updatePairLabels() {
  Array.from(fieldList.children).forEach((row, index) => {
    const label = row.querySelector('.pair-label');
    if (label) {
      label.textContent = `Pair ${getPairId(index).toUpperCase()}`;
    }
  });
}

function createFieldRow(type = '', value = '') {
  const row = document.createElement('div');
  row.className = 'field-row';

  const fieldBlock = document.createElement('div');
  fieldBlock.className = 'field-block';

  const pairLabel = document.createElement('div');
  pairLabel.className = 'pair-label';
  pairLabel.textContent = 'Pair A';

  const pairWrapper = document.createElement('div');
  pairWrapper.className = 'field-pair';

  const typeWrapper = document.createElement('div');
  const typeLabel = document.createElement('label');
  typeLabel.textContent = 'Type';
  const typeInput = document.createElement('input');
  typeInput.type = 'text';
  typeInput.placeholder = 'Enter type';
  typeInput.value = type;
  typeInput.dataset.prevValue = type;
  typeInput.addEventListener('input', () => handleFieldInput(row, 'Type', typeInput));
  typeWrapper.append(typeLabel, typeInput);

  const valueWrapper = document.createElement('div');
  const valueLabel = document.createElement('label');
  valueLabel.textContent = 'Value';
  const valueInput = document.createElement('input');
  valueInput.type = 'text';
  valueInput.placeholder = 'Enter value';
  valueInput.value = value;
  valueInput.dataset.prevValue = value;
  valueInput.addEventListener('input', () => handleFieldInput(row, 'Value', valueInput));
  valueWrapper.append(valueLabel, valueInput);

  pairWrapper.append(typeWrapper, valueWrapper);
  fieldBlock.append(pairLabel, pairWrapper);

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'remove-btn';
  removeBtn.textContent = '×';
  removeBtn.title = 'Remove field';
  removeBtn.addEventListener('click', () => {
    row.remove();
    updatePairLabels();
  });

  row.append(fieldBlock, removeBtn);
  return row;
}

function addFieldRow(type = '', value = '') {
  fieldList.appendChild(createFieldRow(type, value));
  updatePairLabels();
}

function getFieldData() {
  const rows = Array.from(fieldList.querySelectorAll('.field-row'));
  return rows
    .map((row) => {
      const inputs = row.querySelectorAll('input');
      return {
        type: inputs[0].value.trim(),
        value: inputs[1].value.trim(),
      };
    })
    .filter((pair) => pair.type && pair.value); // Both Type AND Value must be filled
}

function buildMetadataCode(pairId, insertPosition, metadataDetails) {
  // PPP II X ZZ OO DELTAS = pair id, generated insert index, marker, counts, and delta positions.
  const pppId = (encodePairIdToNumber(pairId) || '000').padStart(3, '0');
  const ii = insertPosition.toString().padStart(2, '0');
  const x = '9';
  const zz = metadataDetails.zeroCount || '00';
  const oo = metadataDetails.oneCount || '00';
  const zeroDeltas = (metadataDetails.zeroDeltas || []).join('');
  const oneDeltas = (metadataDetails.oneDeltas || []).join('');
  return `${pppId}${ii}${x}${zz}${oo}${zeroDeltas}${oneDeltas}`;
}

async function createSha256Seed(seedString) {
  if (!window.crypto || !window.crypto.subtle) {
    throw new Error('SHA-256 is not available in this browser context.');
  }

  const encodedSeed = new TextEncoder().encode(seedString);
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', encodedSeed);
  const hashBytes = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashBytes.map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const numericSeed = (
    (hashBytes[0] * 0x1000000) +
    (hashBytes[1] << 16) +
    (hashBytes[2] << 8) +
    hashBytes[3]
  ) >>> 0;

  return { hashHex, hashBytes, numericSeed };
}

function createSeededRandom(numericSeed) {
  let state = numericSeed >>> 0;

  return function seededRandom() {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function generatePermutation(size, numericSeed) {
  const permutation = Array.from({ length: size }, (_, index) => index);
  const random = createSeededRandom(numericSeed);

  // Fisher-Yates shuffle. Same numeric seed gives the exact same P every time.
  for (let index = size - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [permutation[index], permutation[swapIndex]] = [permutation[swapIndex], permutation[index]];
  }

  validatePermutation(permutation, size);
  return permutation;
}

function buildInversePermutation(permutation) {
  const inverse = new Array(permutation.length);
  permutation.forEach((sourcePosition, permutedPosition) => {
    inverse[sourcePosition] = permutedPosition;
  });
  validatePermutation(inverse, permutation.length);
  return inverse;
}

function validatePermutation(permutation, size = PERMUTATION_SIZE) {
  if (!Array.isArray(permutation) || permutation.length !== size) {
    throw new Error(`Permutation must contain exactly ${size} positions.`);
  }

  const seen = new Set(permutation);
  if (seen.size !== size) {
    throw new Error('Permutation contains duplicate positions.');
  }

  for (let index = 0; index < size; index += 1) {
    if (!seen.has(index)) {
      throw new Error(`Permutation is missing position ${index}.`);
    }
  }
}

async function createPermutationSystem(seedString, size = PERMUTATION_SIZE) {
  const seed = await createSha256Seed(seedString);
  const permutation = generatePermutation(size, seed.numericSeed);
  const inversePermutation = buildInversePermutation(permutation);

  return {
    seedString,
    seedHash: seed.hashHex,
    numericSeed: seed.numericSeed,
    permutation,
    inversePermutation,
  };
}

function validateRowWidth(row, size = PERMUTATION_SIZE) {
  if (!Array.isArray(row) || row.length !== size) {
    throw new Error(`Every matrix row must contain exactly ${size} positions.`);
  }
}

function permuteRow(row, permutation) {
  validateRowWidth(row, permutation.length);
  return permutation.map((sourcePosition) => row[sourcePosition]);
}

function inversePermuteRow(permutedRow, inversePermutation) {
  validateRowWidth(permutedRow, inversePermutation.length);
  return inversePermutation.map((permutedPosition) => permutedRow[permutedPosition]);
}

function permuteMatrix(matrix, permutation) {
  return matrix.map((row) => permuteRow(row, permutation));
}

function inversePermuteMatrix(permutedMatrix, inversePermutation) {
  return permutedMatrix.map((row) => inversePermuteRow(row, inversePermutation));
}

function rowsAreEqual(left, right) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function matricesAreEqual(left, right) {
  return left.length === right.length && left.every((row, index) => rowsAreEqual(row, right[index]));
}

function validatePermutationRecovery(matrix, permutation, inversePermutation) {
  return matrix.every((row) => {
    const recovered = inversePermuteRow(permuteRow(row, permutation), inversePermutation);
    return rowsAreEqual(row, recovered);
  });
}

function buildCodeMatrix(codeStrings, size = PERMUTATION_SIZE) {
  if (codeStrings.length === 0) return [];

  return codeStrings.map((code) => {
    if (code.length !== size) {
      throw new Error(`Encoded code must be exactly ${size} positions, but found ${code.length}.`);
    }
    return code.split('');
  });
}

function flattenMatrixRowWise(matrix) {
  return matrix.map((row) => row.join('')).join('');
}

function rebuildMatrixFromRowWiseStream(stream, rowCount, columnCount = PERMUTATION_SIZE) {
  const expectedLength = rowCount * columnCount;
  if (stream.length !== expectedLength) {
    throw new Error(`Recovered stream length must be ${expectedLength}, but found ${stream.length}.`);
  }

  const matrix = [];
  for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
    const start = rowIndex * columnCount;
    matrix.push(stream.slice(start, start + columnCount).split(''));
  }
  return matrix;
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.subarray(index, index + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function getZstdModule() {
  if (!zstdModulePromise) {
    zstdModulePromise = import(ZSTD_MODULE_URL).then(async (zstd) => {
      await zstd.init(ZSTD_WASM_URL);
      return zstd;
    });
  }
  return zstdModulePromise;
}

async function compressPermutedMatrixRowWise(permutedMatrix, matrixName) {
  const rowCount = permutedMatrix.length;
  const columnCount = permutedMatrix[0] ? permutedMatrix[0].length : 0;
  if (columnCount !== PERMUTATION_SIZE) {
    throw new Error(`${matrixName} must have exactly ${PERMUTATION_SIZE} columns before compression.`);
  }

  const rowWiseStream = flattenMatrixRowWise(permutedMatrix);
  const inputBytes = new TextEncoder().encode(rowWiseStream);
  const zstd = await getZstdModule();
  const compressedBytes = zstd.compress(inputBytes, 10);
  const decompressedBytes = zstd.decompress(compressedBytes);
  const recoveredStream = new TextDecoder().decode(decompressedBytes);
  const recoveredMatrix = rebuildMatrixFromRowWiseStream(recoveredStream, rowCount, columnCount);

  return {
    matrixName,
    rowCount,
    columnCount,
    rowWiseStream,
    rowWiseLength: rowWiseStream.length,
    originalBytes: inputBytes.length,
    compressedBytes,
    compressedBase64: bytesToBase64(compressedBytes),
    recoveredStream,
    recoveredMatrix,
    recoveryOk: recoveredStream === rowWiseStream && matricesAreEqual(permutedMatrix, recoveredMatrix),
  };
}

function formatMatrixRowPreview(row, edgeSize = 24) {
  if (row.length <= edgeSize * 2) {
    return row.join(', ');
  }

  const start = row.slice(0, edgeSize).join(', ');
  const end = row.slice(-edgeSize).join(', ');
  return `${start}, ..., ${end}`;
}

function formatVectorDisplay(vector) {
  return `[${vector.join(', ')}]`;
}

function formatStreamPreview(stream, edgeSize = 80) {
  if (stream.length <= edgeSize * 2) {
    return stream;
  }
  return `${stream.slice(0, edgeSize)}...${stream.slice(-edgeSize)}`;
}

function formatBytePreview(bytes, edgeSize = 32) {
  const values = Array.from(bytes);
  if (values.length <= edgeSize * 2) {
    return values.join(', ');
  }

  const start = values.slice(0, edgeSize).join(', ');
  const end = values.slice(-edgeSize).join(', ');
  return `${start}, ..., ${end}`;
}

function formatStep7CompressionDisplay(result) {
  return [
    `STEP 7 - ZSTD ROW-WISE COMPRESSION FOR ${result.matrixName}`,
    `Row-wise stream rule: write row 1, then row 2, then row 3, with no separator.`,
    `Matrix shape metadata kept for recovery: rows=${result.rowCount}, columns=${result.columnCount}`,
    `Row-wise stream length: ${result.rowWiseLength} characters`,
    `Original UTF-8 bytes: ${result.originalBytes}`,
    `ZSTD compressed bytes: ${result.compressedBytes.length}`,
    `Full ZSTD compressed byte output: [${Array.from(result.compressedBytes).join(', ')}]`,
    `Final Base64 code length: ${result.compressedBase64.length} characters`,
    `Full Base64 code: ${result.compressedBase64}`,
    `Recovered stream preview: ${formatStreamPreview(result.recoveredStream, 80)}`,
    `ZSTD decompress + rebuild matrix exact recovery: ${result.recoveryOk}`,
  ].join('\n');
}

function formatPermutationSystemDisplay(system) {
  const sampleRow = Array.from({ length: PERMUTATION_SIZE }, (_, index) => index);
  const permutedSample = permuteRow(sampleRow, system.permutation);
  const recoveredSample = inversePermuteRow(permutedSample, system.inversePermutation);
  const sampleRecoveryOk = rowsAreEqual(sampleRow, recoveredSample);

  return [
    '=== DETERMINISTIC PERMUTATION SYSTEM ===',
    `Seed string: ${system.seedString}`,
    `SHA-256 seed hash: ${system.seedHash}`,
    `Numeric seed: ${system.numericSeed}`,
    `Permutation size: ${PERMUTATION_SIZE}`,
    '',
    'Permutation vector P:',
    formatVectorDisplay(system.permutation),
    '',
    'Inverse permutation vector P_inverse:',
    formatVectorDisplay(system.inversePermutation),
    '',
    'Permutation function:',
    '  permuted_row[i] = original_row[P[i]]',
    '',
    'Inverse recovery function:',
    '  original_row[i] = permuted_row[P_inverse[i]]',
    '',
    '210-element sample row demonstration:',
    `  sample row       : [${formatMatrixRowPreview(sampleRow, 18)}]`,
    `  permuted sample  : [${formatMatrixRowPreview(permutedSample, 18)}]`,
    `  recovered sample : [${formatMatrixRowPreview(recoveredSample, 18)}]`,
    `  inverse_permute(permute(row)) == row: ${sampleRecoveryOk}`,
  ].join('\n');
}

function formatMatrixDisplay(matrix, pairId, entries = [], title = 'Matrix') {
  const lines = [];
  const columnCount = matrix[0] ? matrix[0].length : 0;

  lines.push(`Pair ID: ${pairId}`);
  lines.push(`${title} Format: [${matrix.length} codes × ${columnCount} code positions]`);
  lines.push(`Display: showing first and last columns only; middle columns are shortened with ...`);
  lines.push('');
  lines.push('Codes placed one below the other:');

  if (entries.length > 0) {
    entries.forEach((entry, idx) => {
      lines.push(`  Row ${idx + 1}: ${entry.metadataCode}.omiiii | Char: '${entry.char}' | Field: ${entry.fieldLabel}`);
    });
  } else {
    matrix.forEach((row, idx) => {
      lines.push(`  Row ${idx + 1}: [${formatMatrixRowPreview(row)}]`);
    });
  }

  lines.push('');
  lines.push('Matrix in Bracket Format:');
  lines.push('[');

  matrix.forEach((row, rowIndex) => {
    const rowStr = `  [${formatMatrixRowPreview(row)}]${rowIndex < matrix.length - 1 ? ',' : ''}`;
    lines.push(rowStr);
  });

  lines.push(']');
  return lines.join('\n');
}

function encryptData(data) {
  const json = JSON.stringify(data, null, 2);
  return btoa(unescape(encodeURIComponent(json)));
}

function getHiddenFolderLocationMessage() {
  const localPath = getHiddenFolderLocalPath();
  const pathMessage = localPath ? localPath : hiddenFolderName;
  return `Hidden folder location:\n- ${pathMessage}\n- Simulated under localStorage key: virtualFS`;
}

function getHiddenFolderContentsMessage() {
  const fs = loadVirtualFS();
  const folder = fs[hiddenFolderName] || {};
  const lines = [getHiddenFolderLocationMessage(), '', 'Hidden folder contents:'];
  const pairIds = Object.keys(folder);
  if (pairIds.length === 0) {
    lines.push('  (no hidden files yet)');
  } else {
    pairIds.forEach((pairId) => {
      lines.push(`${pairId.toUpperCase()}/`);
      folder[pairId].forEach((file) => lines.push(`  - ${file.filename}`));
    });
  }
  return lines.join('\n');
}

function getHiddenFolderLocalPath() {
  if (window.location.protocol !== 'file:') {
    return null;
  }

  const currentPath = decodeURIComponent(window.location.pathname);
  const directoryPath = currentPath.replace(/\/[^/]*$/, '');
  return `file://${directoryPath}/${hiddenFolderName}`;
}

function openHiddenFolderLocation() {
  const localPath = getHiddenFolderLocalPath();
  if (!localPath) {
    alert('Unable to open the hidden folder in the file manager because this page is not running from a local file URL.');
    return;
  }

  window.open(localPath, '_blank');
}

addRowBtn.addEventListener('click', () => addFieldRow());

if (encryptBtn) {
  encryptBtn.addEventListener('click', async () => {
    const rows = Array.from(fieldList.querySelectorAll('.field-row'));
    if (rows.length === 0) {
      outputArea.textContent = 'Please add at least one pair before encrypting.';
      return;
    }

    // Validate that all rows have BOTH Type and Value filled
    const emptyRows = rows.filter((row) => {
      const inputs = row.querySelectorAll('input');
      const type = inputs[0].value.trim();
      const value = inputs[1].value.trim();
      return !type || !value;
    });

    if (emptyRows.length > 0) {
      outputArea.textContent = 'ERROR: All Type and Value fields must be filled. Please complete all fields before encrypting.';
      return;
    }

    const data = getFieldData();
    if (data.length === 0) {
      outputArea.textContent = 'Please fill at least one Type and Value pair before encrypting.';
      return;
    }

    const seedString = DEFAULT_PERMUTATION_SEED;
    let permutationSystem;
    try {
      permutationSystem = await createPermutationSystem(seedString);
    } catch (error) {
      outputArea.textContent = `ERROR: Unable to create deterministic permutation system.\n${error.message}`;
      return;
    }

    const encryptedEntries = [];
    data.forEach((pair, pairIndex) => {
      const pairId = getPairId(pairIndex);
      const typeChars = pair.type ? pair.type.split('') : [];
      const valueChars = pair.value ? pair.value.split('') : [];
      const sequence = [...typeChars, ':', ...valueChars];

      sequence.forEach((char, sequenceIndex) => {
        const fieldLabel = char === ':' ? 'Colon' : sequenceIndex < typeChars.length ? 'Type' : 'Value';
        const charBinary = to8BitBinary(char.charCodeAt(0));
        const fillerBits = getRandomBitString(92);
        const insertPosition = Math.floor(Math.random() * 93);
        const fullBits = fillerBits.slice(0, insertPosition) + charBinary + fillerBits.slice(insertPosition);
        const metadataDetails = buildPositionsMetadata(fullBits);
        const createdFile = createFileInPair(pairId, fieldLabel, insertPosition, fullBits, metadataDetails.metadata, metadataDetails);
        const metadataCode = buildMetadataCode(pairId, insertPosition, metadataDetails);

        encryptedEntries.push({
          fileName: createdFile.filename,
          pairId,
          fieldLabel,
          char,
          sequenceIndex: sequenceIndex + 1,
          binary: charBinary,
          fullBits,
          insertPosition,
          metadataDetails,
          metadataCode,
          originalType: pair.type,
          originalValue: pair.value,
        });
      });
    });

    if (encryptedEntries.length === 0) {
      outputArea.textContent = 'Please fill at least one Type or Value before encrypting.';
      return;
    }

    const groupedByPair = {};
    encryptedEntries.forEach((entry) => {
      if (!groupedByPair[entry.pairId]) {
        groupedByPair[entry.pairId] = [];
      }
      groupedByPair[entry.pairId].push(entry);
    });

    const summaryLines = [
      formatPermutationSystemDisplay(permutationSystem),
      '',
      '=== ENCRYPTED PAYLOAD METADATA & MATRICES ===\n',
    ];
    
    const sortedPairIds = Object.keys(groupedByPair).sort();
    for (let matrixIndex = 0; matrixIndex < sortedPairIds.length; matrixIndex += 1) {
      const pairId = sortedPairIds[matrixIndex];
      const pairEntries = groupedByPair[pairId];
      const encodedPairId = encodePairIdToNumber(pairId);
      const matrixName = `M${matrixIndex + 1}`;
      const permutedMatrixName = `P(${matrixName})`;
      const recoveredMatrixName = `Recovered ${matrixName}`;
      const compressedMatrixName = `ZSTD(${permutedMatrixName})`;
      
      summaryLines.push(`\n${'='.repeat(80)}`);
      summaryLines.push(`${matrixName} - PAIR ID: ${encodedPairId} (${pairId.toUpperCase()})`);
      summaryLines.push(`${'='.repeat(80)}\n`);
      
      summaryLines.push('GENERATED FILE METADATA:');
      summaryLines.push('Format: PPP II X ZZ OO [DELTAS]');
      summaryLines.push('');
      
      // Display generated filenames/metadata for this pair
      pairEntries.forEach((entry, idx) => {
        const ii = entry.insertPosition.toString().padStart(2, '0');
        const zz = entry.metadataDetails.zeroCount || '00';
        const oo = entry.metadataDetails.oneCount || '00';
        
        summaryLines.push(`[${idx + 1}] ${entry.metadataCode}.omiiii`);
        summaryLines.push(`    Char: '${entry.char}' | Field: ${entry.fieldLabel} | Binary: ${entry.binary}`);
        summaryLines.push(`    Generated Index: ${ii}, Sequence Index: ${entry.sequenceIndex.toString().padStart(2, '0')}, Zero Count: ${zz}, One Count: ${oo}`);
        summaryLines.push(`    Zero Deltas: [${entry.metadataDetails.zeroDeltas.join(', ')}]`);
        summaryLines.push(`    One Deltas: [${entry.metadataDetails.oneDeltas.join(', ')}]`);
        summaryLines.push('');
      });
      
      const codeStrings = pairEntries.map((entry) => entry.metadataCode);
      let matrix;
      let permutedMatrix;
      let recoveredMatrix;
      let recoveryOk;
      let compressedResult;

      try {
        matrix = buildCodeMatrix(codeStrings);
        permutedMatrix = permuteMatrix(matrix, permutationSystem.permutation);
        recoveredMatrix = inversePermuteMatrix(permutedMatrix, permutationSystem.inversePermutation);
        recoveryOk = validatePermutationRecovery(matrix, permutationSystem.permutation, permutationSystem.inversePermutation);
        compressedResult = await compressPermutedMatrixRowWise(permutedMatrix, compressedMatrixName);
      } catch (error) {
        summaryLines.push(`ERROR while building/permuting matrix for Pair ${encodedPairId} (${pairId.toUpperCase()}): ${error.message}`);
        continue;
      }
      
      summaryLines.push('\n' + '='.repeat(80));
      summaryLines.push(`${matrixName} FOR PAIR ID: ${encodedPairId} (${pairId.toUpperCase()}) [${pairEntries.length} codes × ${matrix[0] ? matrix[0].length : 0} positions]`);
      summaryLines.push('='.repeat(80) + '\n');
      summaryLines.push(formatMatrixDisplay(matrix, `${matrixName} / ${encodedPairId}`, pairEntries, `${matrixName} Original Matrix`));
      summaryLines.push('');
      summaryLines.push(`${permutedMatrixName} = permute(${matrixName})`);
      summaryLines.push(`Recovery validation: inverse_permute(permute(row)) == row for every row in ${matrixName}: ${recoveryOk}`);
      summaryLines.push('');
      summaryLines.push(formatMatrixDisplay(permutedMatrix, `${permutedMatrixName} / ${encodedPairId}`, [], `${permutedMatrixName} Permuted Matrix`));
      summaryLines.push('');
      summaryLines.push(`${recoveredMatrixName} = inverse_permute(${permutedMatrixName})`);
      summaryLines.push(formatMatrixDisplay(recoveredMatrix, `${recoveredMatrixName} / ${encodedPairId}`, [], `${recoveredMatrixName}`));
      summaryLines.push('');
      summaryLines.push(formatStep7CompressionDisplay(compressedResult));
      summaryLines.push('');
    }
    
    summaryLines.push('\n' + '='.repeat(80));
    summaryLines.push('Current hidden file list:');
    summaryLines.push('='.repeat(80) + '\n');
    summaryLines.push(getFilesListText());

    outputArea.textContent = summaryLines.join('\n');
  });
}

if (showLocationBtn) {
  showLocationBtn.addEventListener('click', () => {
    outputArea.textContent = getHiddenFolderContentsMessage();
    openHiddenFolderLocation();
  });
}

if (clearBtn) {
  clearBtn.addEventListener('click', () => {
    const ok = confirm('Delete all virtual files and logs? This cannot be undone.');
    if (!ok) return;
    try {
      localStorage.removeItem('virtualFS');
      localStorage.removeItem('changeLog');
    } catch (e) {
      // ignore
    }
    changeLog = [];
    saveChangeLog();
    saveVirtualFS({});
    hiddenFolderCreated = false;
    if (hiddenFolderBadge) hiddenFolderBadge.textContent = `Hidden folder: not created`;
    outputArea.textContent = 'Cleared virtual files and logs.';
  });
}

addFieldRow();
