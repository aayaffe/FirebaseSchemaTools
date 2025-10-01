// Firestore Schema Analyzer
// Simple script to analyze existing Firestore database and generate schema

const admin = require("firebase-admin");
const fs = require("fs");
const path = require("path");
const OpenAI = require("openai");
const readline = require("readline");

// Check for help flag early
const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
    console.log(`
🔧 Firebase Schema Tools - Command Line Options

Firebase Key Selection:
  --firebase-key=filename.json          Use specific Firebase key file
  --firebase-key-index=1                Use Firebase key by index number
  
Schema Generation:
  --sample-size=20                      Number of documents to sample per collection
  --submodule-path=path                 Custom output directory path
  --override-xref                       Allow inferred x-ref to overwrite preserved ones
  
Development Options:
  --commit-submodule                    Commit changes to submodule
  --push-submodule                      Push submodule after commit
  
Environment Variables:
  GOOGLE_APPLICATION_CREDENTIALS        Path to Firebase service account key
  OPENAI_API_KEY                       OpenAI API key for AI descriptions
  OPENAI_MODEL                         OpenAI model (default: gpt-3.5-turbo)
  OPENAI_MAX_TOKENS                    Max tokens per request (default: 150)
  OPENAI_TEMPERATURE                   Temperature setting (default: 0.3)
  ENABLE_AI_DESCRIPTIONS               Force enable/disable AI (default: auto)

Examples:
  node schema-generator.js --firebase-key=my-project-key.json
  node schema-generator.js --firebase-key-index=1 --sample-size=50
  node schema-generator.js --help
`);
    process.exit(0);
}

// Function to extract Firebase project ID from service account key
function getFirebaseProjectId(keyPath) {
    try {
        const keyContent = fs.readFileSync(keyPath, 'utf8');
        const keyData = JSON.parse(keyContent);
        return keyData.project_id || 'unknown-project';
    } catch (error) {
        console.warn(`⚠️  Could not extract project ID from ${keyPath}:`, error.message);
        return 'unknown-project';
    }
}

// Function to get schema directory for a specific Firebase project
function getSchemaDir(projectId) {
    return path.join("schemas", projectId);
}

// Function for interactive Firebase key selection
function interactiveKeySelection(serviceAccountFiles) {
    return new Promise((resolve) => {
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout
        });

        console.log(`\n💡 Please select a Firebase service account key:`);
        console.log(`   Type the number (1-${serviceAccountFiles.length}) and press Enter:`);
        
        const askForSelection = () => {
            rl.question('Your choice: ', (answer) => {
                const choice = parseInt(answer);
                
                if (isNaN(choice) || choice < 1 || choice > serviceAccountFiles.length) {
                    console.log(`❌ Invalid choice. Please enter a number between 1 and ${serviceAccountFiles.length}`);
                    askForSelection();
                } else {
                    const selectedFile = serviceAccountFiles[choice - 1];
                    const keyPath = path.join("keys", selectedFile);
                    console.log(`🔑 Selected Firebase key: ${keyPath}`);
                    rl.close();
                    resolve(keyPath);
                }
            });
        };

        askForSelection();
    });
}

// Function to find Firebase service account key in keys directory
// Function to find Firebase service account key in keys directory
async function findFirebaseServiceAccountKey() {
    const keysDir = "keys";
    
    // First check if GOOGLE_APPLICATION_CREDENTIALS is already set and the file exists
    if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        const envKeyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
        if (fs.existsSync(envKeyPath)) {
            console.log(`🔑 Firebase credentials loaded from environment variable: ${envKeyPath}`);
            return envKeyPath;
        } else {
            console.log(`⚠️  Environment variable GOOGLE_APPLICATION_CREDENTIALS points to non-existent file: ${envKeyPath}`);
            console.log(`   Looking for Firebase keys in local 'keys/' directory instead...`);
        }
    }

    if (!fs.existsSync(keysDir)) {
        return null;
    }

    try {
        const files = fs.readdirSync(keysDir);
        
        // Look for Firebase service account key files
        const serviceAccountFiles = files.filter(file => {
            return file.endsWith('.json') && 
                   (file.includes('firebase') || 
                    file.includes('adminsdk') || 
                    file.includes('service-account'));
        });

        if (serviceAccountFiles.length === 0) {
            return null;
        }

        if (serviceAccountFiles.length === 1) {
            const keyPath = path.join(keysDir, serviceAccountFiles[0]);
            console.log(`🔑 Firebase service account key found: ${keyPath}`);
            return keyPath;
        }

        // Multiple files found - let user select
        console.log(`🔑 Found ${serviceAccountFiles.length} Firebase service account keys:`);
        serviceAccountFiles.forEach((file, index) => {
            console.log(`   ${index + 1}. ${file}`);
        });

        // Check for command line argument to specify key file
        const args = process.argv.slice(2);
        const keyFileArg = args.find(arg => arg.startsWith('--firebase-key='));
        
        if (keyFileArg) {
            const specifiedKey = keyFileArg.split('=')[1];
            if (serviceAccountFiles.includes(specifiedKey)) {
                const keyPath = path.join(keysDir, specifiedKey);
                console.log(`🔑 Using specified Firebase key: ${keyPath}`);
                return keyPath;
            } else {
                console.log(`⚠️  Specified key file '${specifiedKey}' not found in available options`);
            }
        }

        // Check for index-based selection
        const keyIndexArg = args.find(arg => arg.startsWith('--firebase-key-index='));
        if (keyIndexArg) {
            const specifiedIndex = parseInt(keyIndexArg.split('=')[1]) - 1;
            if (specifiedIndex >= 0 && specifiedIndex < serviceAccountFiles.length) {
                const selectedFile = serviceAccountFiles[specifiedIndex];
                const keyPath = path.join(keysDir, selectedFile);
                console.log(`🔑 Using Firebase key at index ${specifiedIndex + 1}: ${keyPath}`);
                return keyPath;
            } else {
                console.log(`⚠️  Invalid key index '${specifiedIndex + 1}'. Valid range: 1-${serviceAccountFiles.length}`);
            }
        }

        // Check if running in interactive mode (TTY)
        if (process.stdin.isTTY && process.stdout.isTTY) {
            // Interactive selection
            return await interactiveKeySelection(serviceAccountFiles);
        } else {
            // Non-interactive mode - show usage instructions and exit
            console.log(`\n💡 Multiple Firebase keys found. Please specify which one to use:`);
            console.log(`   Option 1 - By filename:`);
            console.log(`     node schema-generator.js --firebase-key=filename.json`);
            console.log(`   Option 2 - By index number:`);
            console.log(`     node schema-generator.js --firebase-key-index=1`);
            console.log(`   Option 3 - Set environment variable:`);
            console.log(`     set GOOGLE_APPLICATION_CREDENTIALS=path/to/your/key.json`);
            console.log(`   Option 4 - Interactive mode:`);
            console.log(`     Run in a terminal with TTY support for interactive selection`);
            
            process.exit(1);
        }
        
    } catch (error) {
        console.warn(`⚠️  Could not scan keys directory:`, error.message);
        return null;
    }
}// Function to help users create a Firebase service account key
function createFirebaseKeyHelper() {
    const keysDir = "keys";
    if (!fs.existsSync(keysDir)) {
        fs.mkdirSync(keysDir, { recursive: true });
    }

    const readmePath = path.join(keysDir, "README-firebase-setup.txt");
    if (!fs.existsSync(readmePath)) {
        fs.writeFileSync(
            readmePath,
            `# Firebase Service Account Setup

1. Go to Firebase Console: https://console.firebase.google.com/
2. Select your project
3. Go to Project Settings (gear icon) > Service Accounts
4. Click "Generate new private key"
5. Save the downloaded JSON file to this 'keys' directory
6. The file should be named something like: your-project-firebase-adminsdk-xxxxx.json

The schema generator will automatically detect and use any JSON file in this directory
that contains 'firebase', 'adminsdk', or 'service-account' in the filename.

If multiple Firebase keys are found, you can specify which one to use:
- By filename: node schema-generator.js --firebase-key=filename.json
- By index: node schema-generator.js --firebase-key-index=1
- By environment variable: set GOOGLE_APPLICATION_CREDENTIALS=path/to/key.json
`
        );
        console.log(`📝 Created Firebase setup guide: ${readmePath}`);
    }
    return false;
}

// Function to get schema directory for a specific Firebase project
function getSchemaDir(projectId) {
    return path.join("schemas", projectId);
}

// Function to create a backup of existing schema before overwriting
function backupExistingSchema(SCHEMA_DIR) {
    // Use the same logic as main() to determine the correct schema directory
    const defaultSubSchemas = SCHEMA_DIR || path.join("schemas");
    const schemaDir = fs.existsSync(defaultSubSchemas) ? defaultSubSchemas : "schema";
    const schemaPath = path.join(schemaDir, "firestore-schema.json");
    
    if (fs.existsSync(schemaPath)) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
        // Save backups next to the canonical schema directory
        const backupPath = path.join(schemaDir, `firestore-schema-backup-${timestamp}.json`);

        try {
            fs.copyFileSync(schemaPath, backupPath);
            console.log(`💾 Created backup: ${backupPath}`);
            return backupPath;
        } catch (error) {
            console.warn(`⚠️  Could not create backup:`, error.message);
        }
    }
    return null;
}

// Function to validate JSON schema file for common issues
function validateSchemaFile(SCHEMA_DIR) {
    // Use the same logic as main() to determine the correct schema directory
    const defaultSubSchemas = SCHEMA_DIR || path.join("schemas");
    const schemaDir = fs.existsSync(defaultSubSchemas) ? defaultSubSchemas : "schema";
    const schemaPath = path.join(schemaDir, "firestore-schema.json");
    
    if (!fs.existsSync(schemaPath)) {
        return { valid: true, message: "No schema file to validate" };
    }

    try {
        const content = fs.readFileSync(schemaPath, "utf8");
        const schema = JSON.parse(content);

        let issuesFound = [];

        // Check for basic structure
        if (!schema.properties) {
            issuesFound.push("Missing 'properties' root object");
        }

        // Check each collection
        if (schema.properties) {
            Object.entries(schema.properties).forEach(
                ([collectionName, collection]) => {
                    if (!collection.properties) {
                        issuesFound.push(
                            `Collection '${collectionName}' missing properties object`
                        );
                    }

                    if (collection.properties) {
                        Object.entries(collection.properties).forEach(
                            ([fieldName, field]) => {
                                if (!field.description || field.description.trim() === "") {
                                    issuesFound.push(
                                        `Field '${collectionName}.${fieldName}' has empty description`
                                    );
                                }
                            }
                        );
                    }
                }
            );
        }

        return {
            valid: issuesFound.length === 0,
            issues: issuesFound,
            message:
                issuesFound.length === 0
                    ? "Schema file is valid"
                    : `Found ${issuesFound.length} issues`,
        };
    } catch (error) {
        return {
            valid: false,
            message: `Invalid JSON: ${error.message}`,
        };
    }
}

// Function to load existing descriptions from previous schema
function loadExistingDescriptions(SCHEMA_DIR) {
    // Use the same logic as main() to determine the correct schema directory
    const defaultSubSchemas = SCHEMA_DIR || path.join("schemas");
    const schemaDir = fs.existsSync(defaultSubSchemas) ? defaultSubSchemas : "schema";
    const schemaPath = path.join(schemaDir, "firestore-schema.json");
    const existingDescriptions = {};

    try {
        if (fs.existsSync(schemaPath)) {
            console.log(`📖 Loading existing descriptions from: ${schemaPath}`);
            const existingSchema = JSON.parse(fs.readFileSync(schemaPath, "utf8"));

            if (existingSchema.properties) {
                Object.entries(existingSchema.properties).forEach(
                    ([collectionName, collectionSchema]) => {
                        if (collectionSchema.properties) {
                                        existingDescriptions[collectionName] = {};
                                        Object.entries(collectionSchema.properties).forEach(
                                            ([fieldName, fieldSchema]) => {
                                                // Preserve the full field schema object so we can keep x-ref, type overrides, etc.
                                                existingDescriptions[collectionName][fieldName] = fieldSchema;
                                            }
                                        );
                                    }
                    }
                );
            }

            const totalDescriptions = Object.values(existingDescriptions).reduce(
                (sum, collection) => sum + Object.keys(collection).length,
                0
            );
            console.log(
                `   ✅ Loaded ${totalDescriptions} existing descriptions from ${Object.keys(existingDescriptions).length
                } collections`
            );
        } else {
            console.log(
                `   ℹ️  No existing schema file found, will generate all descriptions`
            );
        }
    } catch (error) {
        console.warn(`⚠️  Could not load existing descriptions:`, error.message);
    }

    return existingDescriptions;
}

// Function to load OpenAI API key from file
function loadOpenAIKey() {
    const keyFilePaths = [
        "keys/openai-api-key.txt",
        "keys/openai-api-key",
        "keys/openai.key",
        "keys/openai_api_key.txt",
    ];

    // First try environment variable
    if (process.env.OPENAI_API_KEY) {
        console.log(`🔑 OpenAI API key loaded from environment variable`);
        return process.env.OPENAI_API_KEY;
    }

    // Then try key files
    for (const keyPath of keyFilePaths) {
        try {
            if (fs.existsSync(keyPath)) {
                const key = fs.readFileSync(keyPath, "utf8").trim();
                if (key && key.length > 0) {
                    console.log(`🔑 OpenAI API key loaded from: ${keyPath}`);
                    return key;
                }
            }
        } catch (error) {
            console.warn(`⚠️  Could not read key file ${keyPath}:`, error.message);
        }
    }

    return null;
}

// Function to help users create an API key file
function createKeyFileHelper() {
    const keyFile = "keys/openai-api-key.txt";
    if (!fs.existsSync("keys")) {
        fs.mkdirSync("keys", { recursive: true });
    }

    // Create a template file if it doesn't exist
    if (!fs.existsSync(keyFile)) {
        fs.writeFileSync(
            keyFile,
            "# Replace this line with your OpenAI API key\n# Get your key from: https://platform.openai.com/api-keys\n# Remove these comment lines and add only your key\n"
        );
        console.log(`📝 Created template key file: ${keyFile}`);
        console.log(
            `   Edit this file and replace the content with your OpenAI API key`
        );
        return false;
    }

    return true;
}

// Load OpenAI API key
const openaiApiKey = loadOpenAIKey();

// Initialize OpenAI
const openai = openaiApiKey
    ? new OpenAI({
        apiKey: openaiApiKey,
    })
    : null;

// Configuration for AI-powered descriptions
const AI_CONFIG = {
    enabled:
        process.env.ENABLE_AI_DESCRIPTIONS === "true" || openaiApiKey !== null, // Auto-enable if key is found
    model: process.env.OPENAI_MODEL || "gpt-3.5-turbo", // Allow model override
    maxTokens: parseInt(process.env.OPENAI_MAX_TOKENS) || 150,
    temperature: parseFloat(process.env.OPENAI_TEMPERATURE) || 0.3,
};

/**
 * Generate an enhanced field description using OpenAI
 * @param {string} collectionName - Name of the Firestore collection
 * @param {string} fieldName - Name of the field
 * @param {string} fieldType - Type of the field
 * @param {Array} examples - Example values from the field
 * @param {number} frequency - How often the field appears (0-100%)
 * @returns {Promise<string>} Enhanced description
 */
async function generateAIDescription(
    collectionName,
    fieldName,
    fieldType,
    examples,
    frequency
) {
    if (!AI_CONFIG.enabled || !openai) {
        return null; // Fall back to basic description
    }

    try {
        const exampleText =
            examples.length > 0
                ? examples
                    .slice(0, 3)
                    .map((ex) => JSON.stringify(ex))
                    .join(", ")
                : "No examples available";

        const prompt = `You are a database schema documentation expert. Given the following information about a field in a Firestore collection, provide a clear, concise description of what this field represents and its purpose.

Collection: ${collectionName}
Field: ${fieldName}
Type: ${fieldType}
Frequency: ${frequency}% of documents
Examples: ${exampleText}

Provide a brief, technical description (1-2 sentences) explaining what this field stores and its business purpose. Be concise and don't add the field and collection name in the description. Avoid unnecessary jargon. No need to repeat the field name in the description returned.`;

        const response = await openai.chat.completions.create({
            model: AI_CONFIG.model,
            messages: [{ role: "user", content: prompt }],
            max_tokens: AI_CONFIG.maxTokens,
            temperature: AI_CONFIG.temperature,
        });

        const aiDescription = response.choices[0]?.message?.content?.trim();
        if (aiDescription && aiDescription.length > 10) {
            return aiDescription;
        }
    } catch (error) {
        console.warn(
            `⚠️  AI description failed for ${collectionName}.${fieldName}:`,
            error.message
        );
    }

    return null; // Fall back to basic description
}

/**
 * Generate a basic description for fields when AI is disabled or fails
 * @param {string} fieldName - Name of the field
 * @param {string} fieldType - Type of the field
 * @param {Array} examples - Example values
 * @param {number} frequency - Frequency percentage
 * @param {Array} allTypes - All types found for this field
 * @returns {string} Basic description
 */
function generateBasicDescription(
    fieldName,
    fieldType,
    examples,
    frequency,
    allTypes
) {
    let description = `Field appears in ${frequency}% of documents`;

    if (allTypes.length > 1) {
        description += `. Types found: ${allTypes.join(", ")}`;
    }

    if (examples.length > 0) {
        const exampleText = examples
            .slice(0, 3)
            .map((ex) => JSON.stringify(ex))
            .join(", ");
        description += `. Examples: ${exampleText}`;
    }

    // Add some basic field name interpretation
    const fieldHints = {
        id: "Unique identifier for the document",
        owner_id: "User ID of the document owner",
        user_id: "Reference to the associated user",
        created_at: "Timestamp when the document was created",
        updated_at: "Timestamp when the document was last modified",
        name: "Display name or title",
        title: "Display title or heading",
        description: "Detailed description or notes",
        email: "Email address",
        phone: "Phone number",
        address: "Physical address",
        privacy: "Privacy level (PUBLIC, PRIVATE, RESTRICTED)",
        m_ver: "Document version number for sync",
        m_trash: "Soft delete flag",
        m_archive: "Archive status flag",
        expiry_date: "Date when item expires",
        installation_date: "Date when item was installed",
        completion_date: "Date when task was completed",
        due_date: "Date when task is due",
        start_date: "Date when activity starts",
        end_date: "Date when activity ends",
        quantity: "Number of items",
        size: "File size in bytes",
        path: "File storage path",
        url: "Web URL or link",
        media_type: "MIME type of the file",
        file_type: "Type of file",
        category: "Classification category",
        type: "Type or classification",
        priority: "Priority level",
        status: "Current status",
        completed: "Whether task is completed",
        active: "Whether item is active",
        enabled: "Whether feature is enabled",
        weight: "Physical weight",
        length: "Physical length measurement",
        width: "Physical width measurement",
        height: "Physical height measurement",
        price: "Price or cost amount",
        amount: "Monetary amount",
        count: "Number count",
        total: "Total amount or sum",
    };

    const hint = fieldHints[fieldName.toLowerCase()];
    if (hint) {
        description = `${hint}. ${description}`;
    }

    return description;
}

async function analyzeFirestoreSchema(db, sampleSize = 20, options = {}) {
    console.log("🔍 Starting Firestore schema analysis...");

    // Load existing descriptions to preserve user edits
    const existingDescriptions = loadExistingDescriptions(options.SCHEMA_DIR);

    const schema = {
        collections: {},
        generatedAt: new Date().toISOString(),
        sampleSize,
        preservedDescriptions: 0, // Track how many descriptions were preserved
        newDescriptions: 0, // Track how many new descriptions were generated
    };

    try {
        // Get all collections
        const collections = await db.listCollections();
        console.log(`📁 Found ${collections.length} collections`);

        for (const collectionRef of collections) {
            const collectionName = collectionRef.id;
            console.log(`\n📋 Analyzing collection: ${collectionName}`);

            // Get sample documents
            const snapshot = await collectionRef.limit(sampleSize).get();
            const docs = snapshot.docs;

            if (docs.length === 0) {
                console.log(`   ⚠️  Collection is empty, skipping...`);
                continue;
            }

            const fieldAnalysis = {};
            let totalDocs = docs.length;

            // Analyze each document
            docs.forEach((doc) => {
                const data = doc.data();

                Object.entries(data).forEach(([fieldName, value]) => {
                    if (!fieldAnalysis[fieldName]) {
                        fieldAnalysis[fieldName] = {
                            types: new Set(),
                            count: 0,
                            examples: [],
                            valueCounts: new Map(), // track value frequencies for enum detection
                        };
                    }

                    fieldAnalysis[fieldName].count++;
                    fieldAnalysis[fieldName].types.add(getFirestoreType(value));

                    // Track value frequencies (use JSON stringification for objects)
                    try {
                        const key = (value === null || value === undefined) ? String(value) : (typeof value === 'object' ? JSON.stringify(value) : String(value));
                        const prev = fieldAnalysis[fieldName].valueCounts.get(key) || 0;
                        fieldAnalysis[fieldName].valueCounts.set(key, prev + 1);
                    } catch (err) {
                        // ignore value counting errors
                    }

                    // Store example values (first 3)
                    if (fieldAnalysis[fieldName].examples.length < 3) {
                        fieldAnalysis[fieldName].examples.push(value);
                    }
                });
            });

            // Convert analysis to schema format
            console.log(
                `   🧠 Generating descriptions for ${Object.keys(fieldAnalysis).length
                } fields...`
            );

            const fields = await Promise.all(
                Object.entries(fieldAnalysis).map(async ([fieldName, analysis]) => {
                    const frequency = (analysis.count / totalDocs) * 100;
                    const isRequired = frequency > 80; // Consider required if present in >80% of docs

                    // Handle array type prioritization
                    let allTypes = Array.from(analysis.types);
                    let primaryType;
                    let isNullable = allTypes.includes("null");

                    // If we have both empty and non-empty arrays, prioritize non-empty
                    const hasEmptyArray = allTypes.includes("array<empty>");
                    const hasNonEmptyArrays = allTypes.some(
                        (type) => type.startsWith("array<") && type !== "array<empty>"
                    );

                    if (hasEmptyArray && hasNonEmptyArrays) {
                        // Remove empty array type and prioritize non-empty arrays
                        allTypes = allTypes.filter((type) => type !== "array<empty>");
                        primaryType =
                            allTypes.find((type) => type.startsWith("array<")) || allTypes[0];
                    } else {
                        primaryType = allTypes[0]; // Use first type
                    }

                    // Remove null from primary type selection but keep track of nullability
                    if (isNullable && allTypes.length > 1) {
                        const nonNullTypes = allTypes.filter((type) => type !== "null");
                        if (nonNullTypes.length > 0) {
                            primaryType = nonNullTypes[0];
                        }
                    }

                    // Generate enhanced description using AI or fallback to basic
                    let description;
                    // existingDescriptions now stores full field schema objects (or strings for legacy)
                    const preservedField = existingDescriptions[collectionName]?.[fieldName];

                    if (preservedField) {
                        // Preserve existing user-edited description when available
                        if (typeof preservedField === 'string') {
                            description = preservedField;
                            schema.preservedDescriptions++;
                            console.log(`   💾 Preserved existing description for ${fieldName}`);
                        } else if (preservedField.description) {
                            description = preservedField.description;
                            schema.preservedDescriptions++;
                            console.log(`   💾 Preserved existing description for ${fieldName}`);
                        }
                    }

                    if (!description) {
                        // Generate new description
                        schema.newDescriptions++;
                        if (AI_CONFIG.enabled) {
                            console.log(
                                `   🤖 Generating AI description for ${fieldName}...`
                            );
                            const aiDescription = await generateAIDescription(
                                collectionName,
                                fieldName,
                                primaryType,
                                analysis.examples,
                                Math.round(frequency)
                            );

                            if (aiDescription) {
                                description = aiDescription;
                                console.log(`   ✨ Generated AI description for ${fieldName}`);
                            } else {
                                description = generateBasicDescription(
                                    fieldName,
                                    primaryType,
                                    analysis.examples,
                                    Math.round(frequency),
                                    Array.from(analysis.types)
                                );
                                console.log(
                                    `   📝 Generated basic description for ${fieldName}`
                                );
                            }
                        } else {
                            description = generateBasicDescription(
                                fieldName,
                                primaryType,
                                analysis.examples,
                                Math.round(frequency),
                                Array.from(analysis.types)
                            );
                            console.log(`   📝 Generated basic description for ${fieldName}`);
                        }
                    }

                    const idInfo = (primaryType === 'string' || primaryType === 'number') ? detectIdType(analysis.examples) : { idType: null, confidence: 0 };

                    // Determine x-ref (preserve existing x-ref or try to infer)
                    let xRef = null;
                    if (preservedField && typeof preservedField === 'object' && preservedField['x-ref'] && !options.overrideXRef) {
                        // Preserve explicit x-ref unless override flag is set
                        xRef = preservedField['x-ref'];
                    } else {
                        // If field is a DocumentReference, try to infer collection from examples
                        if (primaryType === 'reference') {
                            const inferred = inferRefFromExamples(analysis.examples);
                            if (inferred) xRef = { collection: inferred, representation: 'documentReference' };
                        }

                        // If field name looks like an id (e.g. boat_id), infer an id reference
                        if (!xRef && /(_id|Id)$/.test(fieldName)) {
                            const inferred = inferRefCollectionFromName(fieldName);
                            if (inferred) xRef = { collection: inferred, representation: 'id' };
                        }
                    }

                    // Enum detection heuristics
                    const enumInfo = (() => {
                        try {
                            const vc = analysis.valueCounts || new Map();
                            const entries = Array.from(vc.entries()).filter(([k]) => k !== 'null' && k !== 'undefined');
                            const distinct = entries.length;
                            const totalSeen = Array.from(vc.values()).reduce((a, b) => a + b, 0) || 0;

                            // Quick bail-outs: not enough data or too many distinct values
                            const distinctThreshold = (options.enumDistinctThreshold || 8);
                            if (totalSeen === 0 || distinct === 0 || distinct > distinctThreshold) return null;

                            // Exclude fields that look like IDs by name (e.g. equipment_id, ownerId, id)
                            if (/^(id|.+_id|.+Id)$/.test(fieldName)) return null;

                            // Exclude fields that look like IDs by value patterns: inspect the distinct value keys
                            const idLikeTests = {
                                uuidv4: (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s),
                                mongo: (s) => /^[0-9a-f]{24}$/i.test(s),
                                ulid: (s) => /^[0-9A-Z]{26}$/i.test(s),
                                firebase: (s) => /^[A-Za-z0-9_-]{20,30}$/.test(s),
                                numeric: (s) => /^-?\d+$/.test(s),
                            };

                            let idLikeCount = 0;
                            let checkedKeys = 0;
                            for (const [k] of entries.slice(0, 50)) {
                                if (!k || k === 'null' || k === 'undefined') continue;
                                checkedKeys++;
                                const str = String(k);
                                if (idLikeTests.uuidv4(str) || idLikeTests.mongo(str) || idLikeTests.ulid(str) || idLikeTests.firebase(str) || idLikeTests.numeric(str)) {
                                    idLikeCount++;
                                }
                            }
                            // If a plurality of distinct values look like IDs, skip enum detection
                            if (checkedKeys > 0 && (idLikeCount / checkedKeys) >= 0.5) return null;

                            // Compute sorted entries by frequency
                            const sorted = entries.sort((a, b) => b[1] - a[1]);

                            // If top value is extremely dominant but it's long/entropy-like, skip (likely a token)
                            const topKey = sorted[0] && sorted[0][0];
                            if (topKey && typeof topKey === 'string') {
                                // Heuristics for high entropy: long strings (>40), many non-alphanumeric characters, or base64-like
                                const longLike = topKey.length > 40;
                                const nonAlphaRatio = (topKey.replace(/[A-Za-z0-9]/g, '').length) / Math.max(1, topKey.length);
                                const looksBase64 = /^[A-Za-z0-9+/=]{16,}$/.test(topKey);
                                if (longLike || nonAlphaRatio > 0.3 || looksBase64) {
                                    return null;
                                }
                            }

                            // compute coverage of the top N distinct values (use all values here)
                            const topCount = sorted.reduce((acc, [, cnt]) => acc + cnt, 0);
                            const coverage = totalSeen > 0 ? (topCount / totalSeen) : 0;
                            const coverageThreshold = (options.enumCoverageThreshold != null) ? options.enumCoverageThreshold : 0.85;

                            if (coverage >= coverageThreshold) {
                                // parse back the keys into their original typed values when possible
                                const values = sorted.slice(0, 50).map(([k]) => {
                                    if (/^(?:true|false)$/.test(k)) return k === 'true';
                                    if (/^-?\d+(?:\.\d+)?$/.test(k)) return Number(k);
                                    try {
                                        return JSON.parse(k);
                                    } catch (e) {
                                        return k;
                                    }
                                });
                                return { values, distinct, coverage };
                            }
                        } catch (e) {
                            return null;
                        }
                        return null;
                    })();

                    return {
                        name: fieldName,
                        type: primaryType,
                        required: isRequired,
                        nullable: isNullable,
                        frequency: Math.round(frequency),
                        allTypes: Array.from(analysis.types),
                        examples: analysis.examples,
                        enum: enumInfo,
                        description: description, // Add the enhanced description
                        idType: idInfo.idType,
                        idConfidence: idInfo.confidence,
                        xRef: xRef
                    };
                })
            );

            schema.collections[collectionName] = {
                totalDocuments: totalDocs,
                fields: fields.sort((a, b) => b.frequency - a.frequency), // Sort by frequency
            };

            console.log(`   ✅ Found ${fields.length} fields`);
        }

        return schema;
    } catch (error) {
        console.error("❌ Error analyzing database:", error);
        throw error;
    }
}

function getFirestoreType(value) {
    if (value === null || value === undefined) return "null";
    if (typeof value === "string") return "string";
    if (typeof value === "number") return "number";
    if (typeof value === "boolean") return "boolean";
    if (value instanceof admin.firestore.Timestamp) return "timestamp";
    if (value instanceof admin.firestore.DocumentReference) return "reference";
    if (value instanceof admin.firestore.GeoPoint) return "geopoint";
    if (Array.isArray(value)) {
        // Analyze array contents
        if (value.length === 0) return "array<empty>";

        const elementTypes = new Set();
        value.forEach((item) => {
            elementTypes.add(getFirestoreType(item));
        });

        const typeArray = Array.from(elementTypes);
        if (typeArray.length === 1) {
            return `array<${typeArray[0]}>`;
        } else {
            return `array<${typeArray.join(" | ")}>`;
        }
    }
    if (typeof value === "object" && value !== null) return "map";
    return "unknown";
}

// Detect likely id types from example values (UUIDv4, Mongo ObjectId, ULID, Firebase ID-like, numeric)
function detectIdType(examples) {
    if (!examples || examples.length === 0) return { idType: null, confidence: 0 };

    // helpers
    const isUUIDv4 = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
    const isMongoObjectId = (s) => /^[0-9a-f]{24}$/i.test(s);
    const isULID = (s) => /^[0-9A-Z]{26}$/i.test(s);
    const isFirebaseIdLike = (s) => /^[A-Za-z0-9_-]{20,30}$/.test(s);
    const isNumeric = (s) => /^\d+$/.test(String(s));

    let scores = { uuidv4: 0, mongo: 0, ulid: 0, firebase: 0, numeric: 0 };
    let checked = 0;

    for (const ex of examples.slice(0, 5)) {
        if (typeof ex !== 'string') continue;
        checked++;
        if (isUUIDv4(ex)) scores.uuidv4++;
        if (isMongoObjectId(ex)) scores.mongo++;
        if (isULID(ex)) scores.ulid++;
        if (isFirebaseIdLike(ex)) scores.firebase++;
        if (isNumeric(ex)) scores.numeric++;
    }

    if (checked === 0) return { idType: null, confidence: 0 };

    // pick best scoring
    const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
    const [type, count] = best;
    const confidence = Math.round((count / checked) * 100);

    if (count === 0) return { idType: null, confidence: 0 };

    switch (type) {
        case 'uuidv4': return { idType: 'uuidv4', confidence };
        case 'mongo': return { idType: 'mongoObjectId', confidence };
        case 'ulid': return { idType: 'ulid', confidence };
        case 'firebase': return { idType: 'firebaseIdLike', confidence };
        case 'numeric': return { idType: 'numeric', confidence };
    }

    return { idType: null, confidence: 0 };
}

// Infer collection name from common field naming patterns (e.g. boat_id -> boats)
function inferRefCollectionFromName(fieldName) {
    if (!fieldName || typeof fieldName !== 'string') return null;
    // remove common suffixes
    let base = fieldName.replace(/(_id|Id)$/i, "");
    base = base.replace(/_$/, "");
    base = base.toLowerCase();
    if (!base) return null;
    // naive pluralization
    return base.endsWith('s') ? base : `${base}s`;
}

// Try to infer the referenced collection from example DocumentReference objects or paths
function inferRefFromExamples(examples) {
    if (!examples || !Array.isArray(examples)) return null;
    for (const ex of examples) {
        try {
            if (!ex) continue;
            // Firestore DocumentReference exposes .path
            if (typeof ex === 'object') {
                if (typeof ex.path === 'string' && ex.path.length > 0) {
                    const parts = ex.path.split('/');
                    if (parts.length >= 2) return parts[0];
                }
                // Some SDK objects may have a parent or id
                if (ex.parent && ex.parent.id) return ex.parent.id;
                if (ex.collectionId) return ex.collectionId;
                if (ex._path && typeof ex._path === 'string') {
                    const parts = ex._path.split('/');
                    if (parts.length >= 2) return parts[0];
                }
            }
            if (typeof ex === 'string' && ex.includes('/')) {
                const parts = ex.split('/');
                if (parts.length >= 2) return parts[0];
            }
        } catch (err) {
            // ignore
        }
    }
    return null;
}

function generateTypeScriptInterfaces(schema) {
    let typescript = "// Generated Firestore TypeScript Interfaces\n";
    typescript +=
        "import { Timestamp, DocumentReference, GeoPoint } from 'firebase/firestore';\n\n";

    Object.entries(schema.collections).forEach(
        ([collectionName, collectionData]) => {
            const interfaceName =
                collectionName.charAt(0).toUpperCase() +
                collectionName.slice(1).replace(/s$/, "");

            typescript += `// ${collectionName} collection (${collectionData.totalDocuments} documents sampled)\n`;
            typescript += `export interface ${interfaceName} {\n`;

            collectionData.fields.forEach((field) => {
                let tsType = field.type;
                switch (field.type) {
                    case "timestamp":
                        tsType = "Timestamp";
                        break;
                    case "reference":
                        tsType = "DocumentReference";
                        break;
                    case "geopoint":
                        tsType = "GeoPoint";
                        break;
                    case "map":
                        tsType = "Record<string, any>";
                        break;
                    default:
                        // Handle array types
                        if (typeof field.type === "string" && field.type.startsWith("array<")) {
                            const innerType = field.type.match(/array<(.+)>/)?.[1];
                            if (innerType && innerType !== "empty") {
                                // Convert Firestore types to TypeScript types
                                const convertedInnerType = innerType
                                    .replace(/timestamp/g, "Timestamp")
                                    .replace(/reference/g, "DocumentReference")
                                    .replace(/geopoint/g, "GeoPoint");
                                tsType = `${convertedInnerType}[]`;
                            } else {
                                // Empty arrays or no inner type detected
                                tsType = "any[]";
                            }
                        }
                        break;
                }

                // Add null union type if field is nullable
                if (field.nullable) {
                    tsType = `${tsType} | null`;
                }

                const optional = field.required ? "" : "?";
                const typeComment =
                    field.allTypes.length > 1
                        ? ` // Also found: ${field.allTypes
                            .filter((t) => t !== field.type)
                            .join(", ")}`
                        : "";

                // Build comments and include enum info if present
                const comments = [];
                if (field.description) comments.push(field.description.split("\n")[0]);
                if (field.idType) {
                    const conf = typeof field.idConfidence === "number" ? Math.round(field.idConfidence) : null;
                    comments.push(`idType: ${field.idType}${conf !== null ? `, confidence: ${conf}%` : ""}`);
                }
                if (field.xRef && typeof field.xRef === 'object') {
                    const rep = field.xRef.representation || 'id';
                    const col = field.xRef.collection || field.xRef;
                    comments.push(`ref: ${col} via ${rep}`);
                }
                if (field.type === 'timestamp') comments.push('firebase: timestamp');
                if (field.enum && Array.isArray(field.enum.values) && field.enum.values.length > 0) {
                    comments.push(`enum: ${JSON.stringify(field.enum.values)}`);
                }

                if (comments.length > 0) {
                    typescript += `  // ${comments.join(' | ')}\n`;
                }

                // If enum values are all primitive and not booleans, emit a literal union type in TypeScript
                if (field.enum && Array.isArray(field.enum.values) && field.enum.values.length > 0) {
                    const primitives = field.enum.values.filter(v => ['string','number'].includes(typeof v));
                    const literals = primitives.map(v => (typeof v === 'string') ? `"${v.replace(/"/g, '\\"') }"` : String(v));
                    if (literals.length > 0) {
                        typescript += `  ${field.name}${optional}: ${literals.join(' | ')};${typeComment}\n`;
                        return;
                    }
                }

                typescript += `  ${field.name}${optional}: ${tsType};${typeComment}\n`;
            });

            typescript += `}\n\n`;
        }
    );

    return typescript;
}

function generateJSONSchema(schema) {
    const jsonSchema = {
        $schema: "http://json-schema.org/draft-07/schema#",
        title: "Firestore Database Schema",
        type: "object",
        properties: {},
    };

    Object.entries(schema.collections).forEach(
        ([collectionName, collectionData]) => {
            jsonSchema.properties[collectionName] = {
                type: "object",
                properties: {},
                required: collectionData.fields
                    .filter((f) => f.required)
                    .map((f) => f.name),
            };

            collectionData.fields.forEach((field) => {
                // Use the enhanced description if available, otherwise generate basic one
                let description =
                    field.description ||
                    generateBasicDescription(
                        field.name,
                        field.type,
                        field.examples,
                        field.frequency,
                        field.allTypes
                    );

                let fieldSchema = { description };

                // Emit detected id-type metadata into JSON Schema as an extension
                if (field.idType) {
                    const idMeta = { type: field.idType };
                    if (typeof field.idConfidence === "number") {
                        // detectIdType() returns an integer percentage (0-100). Use it directly.
                        idMeta.confidence = Math.round(field.idConfidence);
                    }
                    fieldSchema["x-id-type"] = idMeta;
                }

                // Emit x-ref metadata explicitly into JSON Schema when present
                if (field.xRef) {
                    // Allow either a preserved object { collection, representation } or a simple string
                    if (typeof field.xRef === 'object') {
                        fieldSchema['x-ref'] = {
                            collection: field.xRef.collection || null,
                            representation: field.xRef.representation || null,
                        };
                    } else {
                        fieldSchema['x-ref'] = field.xRef;
                    }
                }

                // Emit Firebase timestamp extension for timestamp fields
                if (field.type === 'timestamp') {
                    // Also keep the ISO string format for consumers that use JSON Schema; provide an explicit firebase type marker
                    fieldSchema['x-firebase-type'] = 'timestamp';
                    // Ensure format is set for timestamp (in case other logic changed it)
                    fieldSchema.type = 'string';
                    fieldSchema.format = 'date-time';
                }

                switch (field.type) {
                    case "string":
                        fieldSchema.type = "string";
                        break;
                    case "timestamp":
                        // Represent Firestore Timestamp as an ISO date-time string in JSON Schema
                        fieldSchema.type = "string";
                        fieldSchema.format = "date-time";
                        break;
                    case "number":
                        fieldSchema.type = "number";
                        break;
                    case "boolean":
                        fieldSchema.type = "boolean";
                        break;
                    case "map":
                        fieldSchema.type = "object";
                        break;
                    default:
                        // Handle array types
                        if (typeof field.type === "string" && field.type.startsWith("array<")) {
                            fieldSchema.type = "array";
                            const innerType = field.type.match(/array<(.+)>/)?.[1];
                            if (innerType && !innerType.includes(" | ")) {
                                // Single type array
                                switch (innerType) {
                                    case "string":
                                        fieldSchema.items = { type: "string" };
                                        break;
                                    case "timestamp":
                                        fieldSchema.items = { type: "string", format: "date-time" };
                                        break;
                                    case "number":
                                        fieldSchema.items = { type: "number" };
                                        break;
                                    case "boolean":
                                        fieldSchema.items = { type: "boolean" };
                                        break;
                                    default:
                                        fieldSchema.items = { type: "string" };
                                }
                            }
                        } else if (
                            field.type === "array" ||
                            field.type === "array<empty>"
                        ) {
                            fieldSchema.type = "array";
                        } else {
                            fieldSchema.type = "string";
                        }
                }

                // Handle nullable fields
                if (field.nullable) {
                    if (Array.isArray(fieldSchema.type)) {
                        fieldSchema.type.push("null");
                    } else {
                        fieldSchema.type = [fieldSchema.type, "null"];
                    }
                }

                // Emit enum values into JSON Schema when detected (primitive values only)
                if (field.enum && Array.isArray(field.enum.values) && field.enum.values.length > 0) {
                    // Only emit enum values for string or number fields. Avoid emitting enums for boolean fields
                    const enumVals = field.enum.values.filter(v => ['string','number'].includes(typeof v));
                    if (enumVals.length > 0) {
                        fieldSchema.enum = enumVals;
                    }
                }

                jsonSchema.properties[collectionName].properties[field.name] =
                    fieldSchema;
            });
        }
    );

    return JSON.stringify(jsonSchema, null, 2);
}

// Parse CLI args (simple)
function parseArgs() {
    const args = process.argv.slice(2);

    const out = {
        sampleSize: 20,
        // Default to dumping into the schemas folder
        submodulePath: "schemas",
        commitSubmodule: false,
        // When true, allow inferred x-ref values to overwrite preserved ones
        overrideXRef: false,
        pushSubmodule: false,
    };

    for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === "--sample-size" && args[i + 1]) {
            out.sampleSize = parseInt(args[++i], 10) || out.sampleSize;
        } else if (a === "--submodule-path" && args[i + 1]) {
            out.submodulePath = args[++i];
        } else if (a === "--override-xref") {
            out.overrideXRef = true;
        } else if (a === "--commit-submodule") {
            out.commitSubmodule = true;
        } else if (a === "--push-submodule") {
            out.pushSubmodule = true;
        }
        // Firebase key args are handled in findFirebaseServiceAccountKey()
    }

    return out;
}

// Main execution
async function main() {
    try {
        // Initialize Firebase Admin SDK
        const firebaseKeyPath = await findFirebaseServiceAccountKey();

        if (!firebaseKeyPath) {
            console.error("❌ No Firebase service account key found!");
            console.log("   Looking for JSON files in 'keys/' directory containing:");
            console.log("   - 'firebase' in filename");
            console.log("   - 'adminsdk' in filename"); 
            console.log("   - 'service-account' in filename");
            
            createFirebaseKeyHelper();
            console.log("\n   Steps to fix:");
            console.log("   1. Download your Firebase service account key from the Firebase Console");
            console.log("   2. Place it in the 'keys/' directory");
            console.log("   3. Run the schema generator again");
            console.log("\n   Alternative options:");
            console.log("   - Set environment variable: set GOOGLE_APPLICATION_CREDENTIALS=path/to/key.json");
            console.log("   - Use command line args: node schema-generator.js --firebase-key=filename.json");
            process.exit(1);
        }

        // Set the credentials path
        process.env.GOOGLE_APPLICATION_CREDENTIALS = firebaseKeyPath;

        // Extract project ID and set up project-specific schema directory
        const projectId = getFirebaseProjectId(firebaseKeyPath);
        const SCHEMA_DIR = getSchemaDir(projectId);
        
        // Ensure the project-specific schema directory exists
        if (!fs.existsSync(SCHEMA_DIR)) {
            fs.mkdirSync(SCHEMA_DIR, { recursive: true });
            console.log(`📁 Created schema directory: ${SCHEMA_DIR}`);
        }

        admin.initializeApp({
            credential: admin.credential.applicationDefault(),
        });

        const db = admin.firestore();

        console.log(`🚀 Starting Firestore schema analysis for project: ${projectId}\n`);

        // Show AI configuration status
        console.log("🤖 AI Configuration:");
        console.log(`   Enabled: ${AI_CONFIG.enabled ? "✅ Yes" : "❌ No"}`);
        console.log(`   Model: ${AI_CONFIG.model}`);
        console.log(`   API Key: ${openaiApiKey ? "✅ Loaded" : "❌ Not found"}`);

        if (AI_CONFIG.enabled && !openaiApiKey) {
            console.log("⚠️  AI descriptions enabled but no API key found.");

            // Try to create a template key file
            const keyFileExists = createKeyFileHelper();

            if (!keyFileExists) {
                console.log("   Template created! Follow these steps:");
                console.log(
                    "   1. Get your API key from: https://platform.openai.com/api-keys"
                );
                console.log("   2. Edit keys/openai-api-key.txt");
                console.log("   3. Replace the content with just your API key");
                console.log("   4. Run the schema generator again");
            } else {
                console.log("   Available key file locations:");
                console.log("   - keys/openai-api-key.txt");
                console.log("   - keys/openai-api-key");
                console.log("   - keys/openai.key");
                console.log("   - keys/openai_api_key.txt");
                console.log("   Or set OPENAI_API_KEY environment variable.");
            }
            console.log("   Falling back to basic descriptions...\n");
        } else if (AI_CONFIG.enabled) {
            console.log("✨ AI-powered descriptions will be generated!\n");
        } else {
            console.log("📝 Using basic field descriptions\n");
        }

        const cli = parseArgs();
        console.log(
            `   CLI: sampleSize=${cli.sampleSize}, submodulePath=${cli.submodulePath}, commitSubmodule=${cli.commitSubmodule}, pushSubmodule=${cli.pushSubmodule}`
        );

        const schema = await analyzeFirestoreSchema(db, cli.sampleSize, { overrideXRef: cli.overrideXRef, SCHEMA_DIR });        // Validate existing schema file before overwriting
        const validation = validateSchemaFile();
        if (!validation.valid) {
            console.log(`⚠️  Schema validation: ${validation.message}`);
            if (validation.issues) {
                validation.issues.forEach((issue) => console.log(`   - ${issue}`));
            }
        }

        // Create backup before overwriting
        const backupPath = backupExistingSchema(SCHEMA_DIR);

        // Determine output base directory. Use project-specific SCHEMA_DIR by default.
        const outBase = SCHEMA_DIR;

        // Ensure output directory exists
        if (!fs.existsSync(outBase)) {
            fs.mkdirSync(outBase, { recursive: true });
            console.log(`📁 Created output directory: ${outBase}`);
        }

        // Save raw analysis inside output base
        const analysisPath = path.join(outBase, "firestore-analysis.json");
        fs.writeFileSync(analysisPath, JSON.stringify(schema, null, 2));
        console.log(`\n📄 Raw analysis saved to: ${analysisPath}`);

        // Generate TypeScript interfaces
        const typescript = generateTypeScriptInterfaces(schema);
        const tsPath = path.join(outBase, "firestore-schema.ts");
        fs.writeFileSync(tsPath, typescript);
        console.log(`📄 TypeScript interfaces saved to: ${tsPath}`);

        // Generate JSON Schema
        const jsonSchema = generateJSONSchema(schema);
        const jsonPath = path.join(outBase, "firestore-schema.json");
        fs.writeFileSync(jsonPath, jsonSchema);
        console.log(`📄 JSON schema saved to: ${jsonPath}`);

        // Optionally commit & push inside submodule
        if (cli.commitSubmodule && outBase !== "schema") {
            try {
                console.log(`\n🔧 Committing changes inside submodule at: ${outBase}`);
                const { execSync } = require("child_process");
                // Run git commands in the submodule root (shared) so the submodule pointer updates correctly
                const submoduleRoot = path.resolve("shared");
                execSync(
                    `git -C ${JSON.stringify(submoduleRoot)} add ${JSON.stringify(
                        path.relative(submoduleRoot, outBase) || "."
                    )}`,
                    { stdio: "inherit" }
                );
                execSync(
                    `git -C ${JSON.stringify(
                        submoduleRoot
                    )} commit -m "chore: update generated schemas"`,
                    { stdio: "inherit" }
                );
                console.log("   ✅ Submodule commit created");

                if (cli.pushSubmodule) {
                    console.log("   🚀 Pushing submodule changes");
                    // Push from the submodule root
                    execSync(`git -C ${JSON.stringify(submoduleRoot)} push`, {
                        stdio: "inherit",
                    });
                    console.log("   ✅ Submodule pushed");
                }
            } catch (err) {
                console.warn(
                    "⚠️  Could not commit/push submodule changes:",
                    err.message
                );
            }
        }

        // Print summary
        console.log("\n📊 ANALYSIS SUMMARY");
        console.log("=".repeat(50));
        console.log(`📈 Description Statistics:`);
        console.log(`   Preserved existing: ${schema.preservedDescriptions}`);
        console.log(`   Generated new: ${schema.newDescriptions}`);
        console.log(
            `   Total fields: ${schema.preservedDescriptions + schema.newDescriptions
            }\n`
        );

        Object.entries(schema.collections).forEach(([name, data]) => {
            console.log(
                `${name}: ${data.fields.length} fields, ${data.totalDocuments} documents`
            );

            // Show top fields
            const topFields = data.fields.slice(0, 3);
            topFields.forEach((field) => {
                console.log(`  • ${field.name} (${field.type}) - ${field.frequency}%`);
            });

            if (data.fields.length > 3) {
                console.log(`  ... and ${data.fields.length - 3} more fields`);
            }
            console.log("");
        });

        console.log("✅ Schema analysis complete!");

        if (schema.newDescriptions > 0) {
            console.log(
                "\n💡 TIP: You can now edit field descriptions in the generated files:"
            );
            console.log(
                `   📝 Edit ${path.join(SCHEMA_DIR, 'firestore-schema.json')} - descriptions will be preserved on next run`
            );
            console.log(
                "   🔧 Field descriptions are in: properties.[collection].properties.[field].description"
            );
            console.log(
                "   🔄 Re-running the analysis will preserve your custom descriptions"
            );
        }
    } catch (error) {
        console.error("❌ Analysis failed:", error.message);
        process.exit(1);
    } finally {
        process.exit(0);
    }
}

// Run the analysis
if (require.main === module) {
    main();
}

// Export functions for use in other scripts
module.exports = {
    validateSchemaFile,
    loadExistingDescriptions,
    generateBasicDescription,
    analyzeFirestoreSchema,
};
