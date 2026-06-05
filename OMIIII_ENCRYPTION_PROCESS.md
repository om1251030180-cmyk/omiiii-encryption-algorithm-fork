# OMIIII Encryption Algorithm - Complete Process Documentation

## Overview
The OMIIII Encryption Algorithm converts user input characters into encoded 100-bit quantized data packages with metadata headers and delta-encoded position tracking.

---

## Step 1: Input Chunk Generation

**Purpose**: Convert the user-typed character into its 8-bit binary representation

**Terminology**:
- **Input Chunk**: The 8-bit binary code representing a single character
- **Process**: Take the character's ASCII value and convert to 8-bit binary

**Example**:
- User types: `H`
- ASCII value of 'H': 72
- 8-bit binary (Input Chunk): `01001000`

---

## Step 2: Quantized Data Generation (100-bit Code)

**Purpose**: Merge the 8-bit input chunk with 92 random bits to create a 100-bit payload

**Terminology**:
- **Filler Bits**: 92 randomly generated binary bits
- **Index Number**: The position (0-92) where the 8-bit input chunk is inserted into the filler bits (stored as 2 digits)
- **Quantized Data** (also called **100-bit Code**): The final 100-bit binary string

**Process**:
1. Generate 92 random binary bits
2. Select a random insertion position (0-92) → store as **Index Number** (2 digits)
3. Insert the 8-bit input chunk at this position
4. Result: 100-bit code

**Example**:
- Input Chunk: `01001000` (character 'H')
- Filler Bits (92 bits): `101010...11010` (random)
- Index Number (insertion position): `45`
- Quantized Data (100 bits): `101010...[01001000]...11010`
  - (First 45 bits of filler) + (8-bit input chunk) + (remaining 47 bits of filler)

---

## Step 3: Metadata Header Construction (Part 1)

**Purpose**: Create the prefix that identifies the pair, sequence, and constant

**Terminology**:
- **Pair ID**: Converted to 3-digit format (000-675)
  - `aa` → `000`, `ab` → `001`, `ac` → `002`, ..., `zz` → `675`
  - Formula: `(first_char_offset × 26) + second_char_offset`
  - Where offset = character_code - 97 (for lowercase a-z)
  
- **Index Number**: 2-digit decimal (insertion position of input chunk in Step 2)
  
- **OMIIII Constant (X)**: Fixed value `9` (1 digit)

**Output Format for Step 3**:
```
[PPP][II][X]
```

Where:
- `PPP` = Pair ID (3 digits, 000-675)
- `II` = Index Number (2 digits, 00-92)
- `X` = Constant OMIIII value (always 9)

**Example** (assuming Pair AA):
- Pair ID: `aa` → `000`
- Index Number from Step 2: `45`
- OMIIII Constant: `9`
- Output: `00045` + `9` = `000459`

---

## Step 4: Zero/One Counting & Header 2 Construction

**Purpose**: Count and document the distribution of bits in the quantized data

**Terminology**:
- **Header 1 (ZZ)**: Count of zero bits in the 100-bit quantized data (2 digits)
- **Header 2 (OO)**: Count of one bits in the 100-bit quantized data (2 digits)

**Process**:
1. Count all `0` bits in the 100-bit quantized data → **ZZ** (zero count)
2. Count all `1` bits in the 100-bit quantized data → **OO** (one count)
3. Verify: ZZ + OO = 100

**Output Format for Step 4**:
```
[PPP][II][X][ZZ][OO]
```

**Example**:
- From Step 3: `000459`
- Quantized Data: `01001000101010...11010` (100 bits total)
- Count of zeros (ZZ): `58`
- Count of ones (OO): `42`
- Output: `000459` + `58` + `42` = `00045958420`

---

## Step 5: Delta Encoding & Position Tracking

**Purpose**: Create a compact representation of zero and one bit positions using delta encoding

**Terminology**:
- **Absolute Positions**: The exact positions (0-99) where zeros and ones occur in the 100-bit code
  
- **Delta Encoding**: Record only the difference (delta) between consecutive positions
  - Formula: `delta[i] = position[i] - position[i-1]`
  - No +/- symbols are used (all deltas are positive integers)
  
- **Delta Stream**: The final delta-encoded sequence
  - **Part 1**: Delta-encoded positions of all zero bits
  - **Part 2**: Delta-encoded positions of all one bits
  - These two parts are **joined directly** (no separator)

**Process**:
1. Find all positions (0-99) where `0` appears in quantized data → list of zero positions
2. Find all positions (0-99) where `1` appears in quantized data → list of one positions
3. Apply delta encoding to zero positions:
   - First delta = first position (no previous position)
   - Subsequent deltas = current position - previous position
4. Apply delta encoding to one positions (same method)
5. Concatenate Part 1 + Part 2 → **Delta Stream**

**Example**:
- Quantized Data (100 bits): `0100101010010...`
  
**Finding Zero Positions**:
- Zeros occur at indices: `[0, 2, 4, 7, 12, 15, ...]`
- Delta encoding: `[0, 2-0=2, 4-2=2, 7-4=3, 12-7=5, 15-12=3, ...]`
- Part 1 (Delta zeros): `0223535...` (variable length)

**Finding One Positions**:
- Ones occur at indices: `[1, 3, 5, 6, 8, 9, 10, ...]`
- Delta encoding: `[1, 3-1=2, 5-3=2, 6-5=1, 8-6=2, 9-8=1, 10-9=1, ...]`
- Part 2 (Delta ones): `1221211...` (variable length)

**Delta Stream** (Part 1 + Part 2):
```
0223535...1221211...
```

---

## Complete Metadata Filename Format

**Final Output Format**:
```
[PPP][II][X][ZZ][OO][DELTA_STREAM].omiiii
```

Where:
- `PPP` = Pair ID (3 digits: 000-675)
- `II` = Index Number (2 digits: 00-92)
- `X` = OMIIII Constant (always 9)
- `ZZ` = Zero bit count (2 digits)
- `OO` = One bit count (2 digits)
- `DELTA_STREAM` = Delta-encoded positions (Part1 zeros + Part2 ones, variable length)
- Extension = `.omiiii` (fixed)

---

## Complete Example Walkthrough

### Input
- **User types**: `H` in the Type field
- **Pair ID**: `aa` (first pair)

### Step 1: Input Chunk
```
Character: H
ASCII: 72
Input Chunk (8-bit): 01001000
```

### Step 2: Quantized Data (100-bit Code)
```
Filler Bits (92 random):     101011010101...11011
Index Number (insertion pos): 35
Quantized Data (100 bits):   101011010101...[01001000]...11011
                             (35 bits filler + 8-bit input + 57 bits filler)
```

### Step 3: Metadata Header Part 1
```
Pair ID (aa):        000
Index Number:        35
OMIIII Constant (X): 9
Result: 000 + 35 + 9 = 000359
```

### Step 4: Zero/One Counting
```
Quantized Data Analysis:
- Total bits: 100
- Zero bits (ZZ): 54
- One bits (OO): 46
- Verification: 54 + 46 = 100 ✓

Result: 000359 + 54 + 46 = 00035954 + 46
```

### Step 5: Delta Encoding
```
Zero Positions in Quantized Data: [0, 1, 3, 5, 9, 12, 18, ...]
Delta Encoded (Part 1):            [0, 1, 2, 2, 4, 3, 6, ...]
→ Part 1: 012243...

One Positions in Quantized Data: [2, 4, 6, 7, 8, 10, 11, ...]
Delta Encoded (Part 2):           [2, 2, 2, 1, 1, 2, 1, ...]
→ Part 2: 222112...

Delta Stream (Part 1 + Part 2): 012243...222112...
```

### Final Metadata Filename
```
000359546012243222112.omiiii
├─ 000 = Pair ID (aa)
├─ 35 = Index Number
├─ 9 = OMIIII Constant
├─ 54 = Zero count
├─ 46 = One count
├─ 012243... = Delta-encoded zero positions
├─ 222112... = Delta-encoded one positions
└─ .omiiii = File extension
```

---

## Terminology Reference Table

| Term | Definition | Example | Format |
|------|-----------|---------|--------|
| **Input Chunk** | 8-bit binary of character | `01001000` (for 'H') | `XXXXXXXX` |
| **Filler Bits** | Random 92-bit string | `1010...1101` | Random bits |
| **Index Number** | Insertion position (0-92) | `35` | `00`-`92` |
| **Quantized Data** (100-bit Code) | Final 100-bit payload | 100 binary digits | 100 bits |
| **Pair ID** | 3-digit pair identifier | `000` (aa), `001` (ab) | `000`-`675` |
| **OMIIII Constant (X)** | Fixed encryption marker | `9` | Always `9` |
| **Header 1 (ZZ)** | Zero bit count | `54` | `00`-`99` |
| **Header 2 (OO)** | One bit count | `46` | `00`-`99` |
| **Absolute Positions** | Bit locations (0-99) | `[0, 2, 4, 7, 12]` | Indices |
| **Delta Encoding** | Position differences | `[0, 2, 2, 3, 5]` | Differences |
| **Part 1** | Delta-encoded zeros | `012243...` | Variable |
| **Part 2** | Delta-encoded ones | `222112...` | Variable |
| **Delta Stream** | Part 1 + Part 2 joined | `012243222112...` | Part1+Part2 |
| **Metadata Filename** | Complete encoded output | `000359546012243222112.omiiii` | PPP+II+X+ZZ+OO+DELTAS |

---

## Key Rules & Constraints

1. **Pair ID Range**: 000-675 (26 × 26 = 676 possible pairs)
2. **Index Number**: 00-92 (insertion position in 92-bit filler)
3. **Quantized Data**: Always exactly 100 bits
4. **Zero Count + One Count**: Always equals 100
5. **Delta Encoding**: No negative numbers, only position differences
6. **File Extension**: Always `.omiiii`
7. **OMIIII Constant**: Always `9` (never changes)

---

## Data Flow Diagram

```
User Input (Character)
    ↓
Step 1: Convert to 8-bit → INPUT CHUNK
    ↓
Step 2: Add 92 random bits + index position → QUANTIZED DATA (100 bits)
    ↓
Step 3: Prefix with Pair ID + Index + Constant X → METADATA HEADER PART 1
    ↓
Step 4: Count zeros & ones in quantized data → METADATA HEADER PART 2
    ↓
Step 5: Delta encode positions of 0s and 1s → DELTA STREAM
    ↓
FINAL OUTPUT: PPP + II + X + ZZ + OO + DELTA_STREAM + .omiiii
```
