const fieldList = document.getElementById('fieldList');
const addRowBtn = document.getElementById('addRowBtn');
const encryptBtn = document.getElementById('encryptBtn');
const showLocationBtn = document.getElementById('showLocationBtn');
const outputArea = document.getElementById('outputArea');
const hiddenFolderBadge = document.getElementById('hiddenFolderBadge');
const clearBtn = document.getElementById('clearBtn');

let hiddenFolderCreated = false;
const hiddenFolderName = '.secure-sync';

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

function buildBitMatrix(bitStrings, bitsPerCode = 209) {
  // bitStrings: array of bit strings for codes of the same pair ID
  // bitsPerCode: 209 or 210 bits per code
  // Returns: matrix[row][column] where rows = bits, columns = codes
  
  if (bitStrings.length === 0) return [];
  
  // Normalize all bit strings to same length (pad or truncate to bitsPerCode)
  const normalizedBits = bitStrings.map(bits => {
    if (bits.length < bitsPerCode) {
      return bits + '0'.repeat(bitsPerCode - bits.length);
    } else if (bits.length > bitsPerCode) {
      return bits.substring(0, bitsPerCode);
    }
    return bits;
  });
  
  // Build matrix: rows = bitsPerCode, columns = number of codes
  // Each row is a bit position, each column is one code's bits at that position
  const matrix = [];
  for (let row = 0; row < bitsPerCode; row++) {
    const matrixRow = [];
    for (let col = 0; col < normalizedBits.length; col++) {
      matrixRow.push(normalizedBits[col][row]);
    }
    matrix.push(matrixRow);
  }
  
  return matrix;
  
  return matrix;
}

function formatMatrixDisplay(matrix, pairId, bitsPerCode, entries = []) {
  // Format matrix for display in bracket array format
  // rows = bitsPerCode (209/210 bit positions)
  // columns = number of codes with headers: PPP II X ZZ OO DELTAS
  
  const lines = [];
  lines.push(`Pair ID: ${pairId}`);
  lines.push(`Matrix Format: [${bitsPerCode} rows × ${matrix[0] ? matrix[0].length : 0} columns]`);
  lines.push('');
  
  const numCodes = matrix[0] ? matrix[0].length : 0;
  
  // Build column headers
  const columnHeaders = entries.map((entry, idx) => buildColumnHeader(pairId, idx + 1, entry));
  
  lines.push('Column Headers:');
  columnHeaders.forEach((h, idx) => {
    lines.push(`  [${idx}]: ${h}`);
  });
  
  lines.push('');
  lines.push('Matrix in Bracket Format:');
  lines.push('[');
  
  // Display bit matrix in bracket format
  for (let bitPos = 0; bitPos < matrix.length; bitPos++) {
    const row = matrix[bitPos];
    const rowStr = '  [' + row.map(bit => bit || '0').join(', ') + ']' + (bitPos < matrix.length - 1 ? ',' : '');
    lines.push(rowStr);
  }
  
  lines.push(']');
  
  return lines.join('\n');
}

function buildColumnHeader(pairId, index, entry) {
  // Build column header: PPP II X ZZ OO DELTAS
  // PPP = 3-digit pair ID (000 for aa, 001 for ab, ..., 675 for zz)
  // pairId is already the encoded number as a string like "000", "001", etc.
  const pppId = (pairId || '000').padStart(3, '0');
  const ii = index.toString().padStart(2, '0');
  const x = '9'; // constant
  
  if (!entry || !entry.metadataDetails) {
    return `${pppId}${ii}${x}`.padEnd(20, ' ');
  }
  
  const zz = entry.metadataDetails.zeroCount || '00';
  const oo = entry.metadataDetails.oneCount || '00';
  const zeroDeltas = (entry.metadataDetails.zeroDeltas || []).join('').substring(0, 6).padEnd(6, ' ');
  const oneDeltas = (entry.metadataDetails.oneDeltas || []).join('').substring(0, 6).padEnd(6, ' ');
  
  return `${pppId}${ii}${x}${zz}${oo}${zeroDeltas}${oneDeltas}`.padEnd(25, ' ');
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
  encryptBtn.addEventListener('click', () => {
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

        encryptedEntries.push({
          fileName: createdFile.filename,
          pairId,
          fieldLabel,
          char,
          sequenceIndex: sequenceIndex + 1,
          binary: charBinary,
          insertPosition,
          metadataDetails,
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

    const summaryLines = ['=== ENCRYPTED PAYLOAD METADATA & MATRICES ===\n'];
    
    Object.keys(groupedByPair).sort().forEach((pairId) => {
      const pairEntries = groupedByPair[pairId];
      const encodedPairId = encodePairIdToNumber(pairId);
      
      summaryLines.push(`\n${'='.repeat(80)}`);
      summaryLines.push(`PAIR ID: ${encodedPairId} (${pairId.toUpperCase()})`);
      summaryLines.push(`${'='.repeat(80)}\n`);
      
      summaryLines.push('GENERATED FILE METADATA:');
      summaryLines.push('Format: PPP II X ZZ OO [DELTAS]');
      summaryLines.push('');
      
      // Display generated filenames/metadata for this pair
      pairEntries.forEach((entry, idx) => {
        const encodedPairId = encodePairIdToNumber(pairId);  // Convert aa->000, ab->001, etc
        const pppId = (encodedPairId || '000').padStart(3, '0');
        const ii = (entry.sequenceIndex).toString().padStart(2, '0');  // Index of field character (1st char = 01, 2nd = 02, etc.)
        const x = '9';
        const zz = entry.metadataDetails.zeroCount || '00';
        const oo = entry.metadataDetails.oneCount || '00';
        const zeroDeltas = (entry.metadataDetails.zeroDeltas || []).join('');
        const oneDeltas = (entry.metadataDetails.oneDeltas || []).join('');
        const metadata = `${pppId}${ii}${x}${zz}${oo}${zeroDeltas}${oneDeltas}`;
        
        summaryLines.push(`[${idx + 1}] ${metadata}.omiiii`);
        summaryLines.push(`    Char: '${entry.char}' | Field: ${entry.fieldLabel} | Binary: ${entry.binary}`);
        summaryLines.push(`    Sequence Index: ${ii}, Zero Count: ${zz}, One Count: ${oo}`);
        summaryLines.push(`    Zero Deltas: [${entry.metadataDetails.zeroDeltas.join(', ')}]`);
        summaryLines.push(`    One Deltas: [${entry.metadataDetails.oneDeltas.join(', ')}]`);
        summaryLines.push('');
      });
      
      // Extract fullBits and entries from each entry
      const bitStrings = pairEntries.map(entry => entry.fullBits || '');
      
      // Create matrix with 209 bits per code
      const bitsPerCode = 209;
      const matrix = buildBitMatrix(bitStrings, bitsPerCode);
      
      summaryLines.push('\n' + '='.repeat(80));
      summaryLines.push(`MATRIX FOR PAIR ID: ${encodedPairId} (${pairId.toUpperCase()}) [${bitsPerCode} bits × ${pairEntries.length} codes]`);
      summaryLines.push('='.repeat(80) + '\n');
      summaryLines.push(formatMatrixDisplay(matrix, encodedPairId, bitsPerCode, pairEntries));
      summaryLines.push('');
    });
    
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
