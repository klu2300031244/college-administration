const mongoose = require("mongoose");
require("dotenv").config();

async function resetDatabase() {
    try {
        await mongoose.connect(process.env.MONGO_URI);

        console.log("Connected to MongoDB");

        // Delete all documents from the database
        await mongoose.connection.dropDatabase();

        console.log("Database reset successfully!");
    } catch (error) {
        console.error("Database reset failed:", error);
    } finally {
        await mongoose.disconnect();
    }
}

resetDatabase();