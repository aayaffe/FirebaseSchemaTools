# � Firebase Schema Tools

> **AI-Powered Firebase Schema Generation** - Intelligent tools for analyzing existing Firestore databases and generating comprehensive schemas with TypeScript interfaces and JSON schema definitions.

[![Firebase](https://img.shields.io/badge/Firebase-FFCA28?style=flat&logo=firebase&logoColor=black)](https://firebase.google.com/)
[![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![OpenAI](https://img.shields.io/badge/OpenAI-412991?style=flat&logo=openai&logoColor=white)](https://openai.com/)

---

## 📋 Table of Contents

- [🚀 Quick Start](#-quick-start)
- [🛠️ Installation & Setup](#️-installation--setup)
- [🔥 Firebase Configuration](#-firebase-configuration)
- [📊 Schema Generation & Analysis](#-schema-generation--analysis)
- [🎯 Available Commands](#-available-commands)
- [📁 Project Structure](#-project-structure)
- [🔧 Advanced Configuration](#-advanced-configuration)
- [🤝 Contributing](#-contributing)

---

## 🚀 Quick Start

```bash
# Clone and setup
git clone <repository-url>
cd firebase-schema-tools
npm install

# Setup Firebase credentials
# Place your Firebase service account key in: keys/your-project-firebase-adminsdk-*.json

# Generate database schema
npm run generate-schema
```

---

## 🛠️ Installation & Setup

### Prerequisites

- 📦 **Node.js** (v16 or higher)
- 🔥 **Firebase Project** with Firestore enabled
- 🗝️ **Service Account Key** from Firebase Console
- 🤖 **OpenAI API Key** (optional, for AI-enhanced descriptions)

### Step-by-Step Installation

1. **Clone Repository**
   ```bash
   git clone <repository-url>
   cd firebase-schema-tools
   ```

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Setup Service Account Key**
   - Download service account key from [Firebase Console](https://console.firebase.google.com/)
   - Place in `keys/` directory
   - File should be named: `your-project-firebase-adminsdk-*.json`
   - Update the path in `schema-generator.js`

4. **Setup OpenAI API Key (Optional)**
   ```bash
   # Create API key file
   echo "your-api-key-here" > keys/openai-api-key.txt
   ```

5. **Verify Setup**
   ```bash
   npm run generate-schema
   ```

---

## 🔥 Firebase Configuration

### 🎯 Service Account Setup

Configure your Firebase service account credentials:

```javascript
// Update in schema-generator.js
process.env.GOOGLE_APPLICATION_CREDENTIALS = 
    "keys\\your-project-firebase-adminsdk-*.json";
```



## 📊 Schema Generation & Analysis

### 🤖 AI-Powered Schema Generation

Generate intelligent database schemas with optional AI-enhanced field descriptions:

```bash
# Generate schema with AI descriptions
npm run generate-schema

# Validate edited schema
npm run validate-schema
```

### 🔧 AI Setup (Optional)

1. **Get OpenAI API Key**
   - Sign up at [OpenAI Platform](https://platform.openai.com/)
   - Generate API key from dashboard

2. **Create Key File**
   ```bash
   # Create API key file
   echo "your-api-key-here" > keys/openai-api-key.txt
   ```

3. **Alternative: Environment Variable**
   ```bash
   # Windows PowerShell
   $env:OPENAI_API_KEY="your-api-key-here"
   
   # Linux/Mac
   export OPENAI_API_KEY="your-api-key-here"
   ```

### 📁 Generated Files

| File | Description | Editable |
|------|-------------|----------|
| `export/schemas/firestore-analysis.json` | Raw analysis data | ❌ |
| `export/schemas/firestore-schema.json` | **Main schema file** | ✅ |
| `export/schemas/firestore-schema.ts` | TypeScript interfaces | ❌ |
| `export/schemas/firestore-schema-backup-*.json` | Automatic backups | ❌ |

### ✨ Key Features

- 🧠 **AI-Enhanced Descriptions**: Context-aware field descriptions
- 💾 **Description Preservation**: User edits preserved between runs
- 🔄 **Incremental Updates**: Only new fields get new descriptions
- 📁 **Automatic Backups**: Previous schemas backed up automatically
- ✅ **Validation**: Built-in schema validation

### 📝 Editing Descriptions

1. **Generate initial schema**
   ```bash
   npm run generate-schema
   ```

2. **Edit descriptions** in `export/schemas/firestore-schema.json`
   ```json
   {
     "properties": {
       "users": {
         "properties": {
           "email": {
             "description": "User's email address for authentication and communication",
             "type": "string"
           }
         }
       }
     }
   }
   ```

3. **Re-run to preserve edits**
   ```bash
   npm run generate-schema
   # Your edits are preserved, new fields get descriptions
   ```

---

## 🎯 Available Commands

### � Schema & Analysis

| Command | Description |
|---------|-------------|
| `npm run generate-schema` | Generate/update database schema |
| `npm run validate-schema` | Validate edited schema file |
| `node schema-generator.js` | Direct schema generation |

### 🔧 Utility Scripts

| Script | Description |
|--------|-------------|
| `schema-generator.js` | Main schema generation tool |
| `validate-schema.js` | Standalone schema validation |

---

## 📁 Project Structure

```
firebase-schema-tools/
├── 📁 keys/                          # Credentials & API keys
│   ├── 🔑 your-project-firebase-*    # Firebase service account
│   └── 📝 openai-api-key.txt         # OpenAI API key (optional)
├── 📁 export/schemas/                # Generated schemas
│   ├── 📊 firestore-analysis.json   # Raw analysis
│   ├── 📝 firestore-schema.json     # Main schema (editable)
│   ├── 🔷 firestore-schema.ts       # TypeScript interfaces
│   └── 💾 firestore-schema-backup-* # Backups
├── 🎛️ schema-generator.js           # Schema generator (AI-powered)
├── ✅ validate-schema.js            # Schema validator
├── 📋 package.json                  # Dependencies & scripts
└── 📖 README.md                     # This documentation
```

---

## 🔧 Advanced Configuration

### 🤖 AI Configuration Options

Configure AI behavior with environment variables:

```bash
# Model selection
export OPENAI_MODEL="gpt-4"              # Default: gpt-3.5-turbo

# Response settings  
export OPENAI_MAX_TOKENS="200"           # Default: 150
export OPENAI_TEMPERATURE="0.2"          # Default: 0.3

# Force enable/disable
export ENABLE_AI_DESCRIPTIONS="true"     # Auto-enabled if key found
```

### 📊 Schema Analysis Settings

Modify schema generation in `schema-generator.js`:

```javascript
// Sample size for analysis
const sampleSize = 20; // Adjust based on collection size

// Field frequency threshold for "required" 
const requiredThreshold = 80; // 80% = required field
```



### 📈 Schema Analytics

Generated schema includes:
- **Field frequency** statistics
- **Type distribution** analysis  
- **Relationship mapping**
- **Data quality** metrics

### 🔍 Validation Reports

```bash
npm run validate-schema
```

Validates:
- ✅ JSON syntax
- ✅ Required structure  
- ✅ Empty descriptions
- ✅ Missing properties
- ✅ Type consistency

---

## 🚀 Usage Workflow

### 🔄 Basic Workflow

1. **Setup Firebase Connection**
   ```bash
   # Place service account key in keys/ directory
   # Update path in schema-generator.js
   ```

2. **Generate Schema**
   ```bash
   npm run generate-schema
   npm run validate-schema
   ```

3. **Customize & Iterate**
   ```bash
   # Edit descriptions in export/schemas/firestore-schema.json
   # Re-run to preserve edits and add new fields
   npm run generate-schema
   ```

### 🛡️ Best Practices

- ✅ Keep service account keys secure and in `.gitignore`
- ✅ Validate schema after manual edits
- ✅ Use meaningful sample sizes for analysis
- ✅ Review AI-generated descriptions for accuracy
- ✅ Backup schemas before major changes

---

## 🤝 Contributing

### 🐛 Reporting Issues

1. Check existing issues
2. Provide minimal reproduction
3. Include Firebase project details and schema generation logs

### 🔧 Development Setup

```bash
# Fork and clone
git clone <your-fork>
cd firebase-schema-tools

# Install dependencies
npm install

# Test schema generation
npm run generate-schema
```

### 📝 Coding Standards

- Follow existing JavaScript patterns
- Add validation for new schema features
- Update documentation for configuration changes
- Test with different Firestore data structures

---

## 📞 Support & Resources

### 🔗 Quick Links

- 📚 [Firebase Admin SDK Documentation](https://firebase.google.com/docs/admin/setup)
- 🏗️ [Firestore Data Model Guide](https://firebase.google.com/docs/firestore/data-model)
- 🤖 [OpenAI API Documentation](https://platform.openai.com/docs)

### 🆘 Troubleshooting

**Common Issues:**

1. **Schema generation fails?** Check service account key path and permissions
2. **Empty schema output?** Verify Firestore database has data
3. **AI descriptions not working?** Check OpenAI API key file location
4. **Permission errors?** Ensure service account has Firestore read permissions

### 💬 Getting Help

- Review generated analysis files for data insights
- Check console output for detailed error messages
- Validate configurations with provided scripts

---

<div align="center">

### � **Firebase Schema Tools** 

*Intelligent • AI-Powered • TypeScript Ready*

</div>