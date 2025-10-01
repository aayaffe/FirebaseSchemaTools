// Schema Validator
// Simple script to validate the generated Firestore schema file

const { validateSchemaFile } = require('./schema-generator');

async function main() {
    console.log("🔍 Validating Firestore schema file...\n");
    
    const validation = validateSchemaFile();
    
    if (validation.valid) {
        console.log("✅ Schema validation passed!");
        console.log(`   ${validation.message}`);
    } else {
        console.log("❌ Schema validation failed!");
        console.log(`   ${validation.message}`);
        
        if (validation.issues && validation.issues.length > 0) {
            console.log("\n📋 Issues found:");
            validation.issues.forEach((issue, index) => {
                console.log(`   ${index + 1}. ${issue}`);
            });
        }
        
        console.log("\n💡 Tips to fix:");
        console.log("   • Ensure all fields have descriptions");
        console.log("   • Check JSON syntax is valid");
        console.log("   • Verify required structure exists");
        
        process.exit(1);
    }
}

if (require.main === module) {
    main();
}

module.exports = { main };
