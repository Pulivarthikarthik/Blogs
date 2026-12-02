const mysql = require('mysql2/promise');
const path = require('path');

// Tell the script exactly where to find your passwords in the backend folder
require('dotenv').config();

async function setupDatabase() {
    try {
        console.log("Connecting to MySQL...");

        // 1. Connect WITHOUT a database name first
        const connection = await mysql.createConnection({
            host: process.env.DB_HOST,
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
        });

        // 2. Create the Database itself!
        await connection.query(`CREATE DATABASE IF NOT EXISTS ${process.env.DB_NAME}`);
        console.log(`✅ Database '${process.env.DB_NAME}' created or already exists.`);

        // 3. Switch to using it
        await connection.query(`USE ${process.env.DB_NAME}`);

        // 4. Create the Users Table with Employee/Reviewer Roles
        await connection.query(`
            CREATE TABLE IF NOT EXISTS users (
                id INT AUTO_INCREMENT PRIMARY KEY,
                email VARCHAR(255) UNIQUE NOT NULL,
                password_hash VARCHAR(255) NOT NULL,
                role ENUM('employee', 'reviewer') DEFAULT 'employee',
                designation VARCHAR(100) NULL,
                otp VARCHAR(6) NULL,
                is_verified BOOLEAN DEFAULT FALSE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log("✅ Table 'users' (with roles) is ready.");

        // Migration: Add columns if they don't exist
        try {
            const [columns] = await connection.query(`SHOW COLUMNS FROM users`);
            const columnNames = columns.map(c => c.Field);

            if (!columnNames.includes('otp')) {
                await connection.query(`ALTER TABLE users ADD COLUMN otp VARCHAR(6) NULL AFTER role`);
                console.log("✅ Column 'otp' added.");
            }
            if (!columnNames.includes('is_verified')) {
                await connection.query(`ALTER TABLE users ADD COLUMN is_verified BOOLEAN DEFAULT FALSE AFTER otp`);
                console.log("✅ Column 'is_verified' added.");
            }
            if (!columnNames.includes('designation')) {
                await connection.query(`ALTER TABLE users ADD COLUMN designation VARCHAR(100) NULL AFTER role`);
                console.log("✅ Column 'designation' added.");
            }
            console.log("✅ Migration: 'users' table is up to date.");
        } catch (migrationError) {
            console.warn("⚠️ Migration notice:", migrationError.message);
        }

        // 5. Create the Articles Table
        await connection.query(`
            CREATE TABLE IF NOT EXISTS articles (
                id INT AUTO_INCREMENT PRIMARY KEY,
                author_id INT NOT NULL,
                title VARCHAR(255) NOT NULL,
                content TEXT NOT NULL,
                image LONGBLOB NULL,
                image_mimetype VARCHAR(100) NULL,
                status ENUM('pending', 'approved', 'published') DEFAULT 'pending',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
            )
        `);
        console.log("✅ Table 'articles' is ready.");

        // Migrations: reviewer role + approved status
        try {
            await connection.query(`ALTER TABLE users MODIFY COLUMN role ENUM('employee', 'reviewer') DEFAULT 'employee'`);
            console.log("✅ Migration: users.role updated to employee/reviewer only.");
        } catch (e) { console.log("Migration note (users.role):", e.message); }
        try {
            await connection.query(`ALTER TABLE articles MODIFY COLUMN status ENUM('pending', 'approved', 'published') DEFAULT 'pending'`);
            console.log("✅ Migration: 'approved' status added to articles.");
        } catch (e) { console.log("Migration note (articles.status):", e.message); }
        try {
            const [articleCols] = await connection.query(`SHOW COLUMNS FROM articles`);
            const articleColNames = articleCols.map(c => c.Field);
            if (!articleColNames.includes('image')) {
                await connection.query(`ALTER TABLE articles ADD COLUMN image LONGBLOB NULL AFTER content`);
                console.log("✅ Migration: 'image' column added to articles.");
            }
            if (!articleColNames.includes('image_mimetype')) {
                await connection.query(`ALTER TABLE articles ADD COLUMN image_mimetype VARCHAR(100) NULL AFTER image`);
                console.log("✅ Migration: 'image_mimetype' column added to articles.");
            }
            if (!articleColNames.includes('linkedin_post_id')) {
                await connection.query(`ALTER TABLE articles ADD COLUMN linkedin_post_id VARCHAR(255) NULL`);
                console.log("✅ Migration: 'linkedin_post_id' column added to articles.");
            }
        } catch (e) { console.log("Migration note (articles.image):", e.message); }

        // 6. Create OTP Auth Table
        await connection.query(`
            CREATE TABLE IF NOT EXISTS otp_auth (
                id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT NOT NULL,
                otp_hash VARCHAR(255) NOT NULL,
                expires_at TIMESTAMP NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
        `);
        console.log("✅ Table 'otp_auth' is ready.");

        // 7. Create Company LinkedIn Token Table (single row for the company page)
        await connection.query(`
            CREATE TABLE IF NOT EXISTS company_linkedin_token (
                id INT PRIMARY KEY DEFAULT 1,
                access_token TEXT NOT NULL,
                organization_id VARCHAR(100) NOT NULL,
                organization_name VARCHAR(255),
                expires_at TIMESTAMP NOT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            )
        `);
        console.log("✅ Table 'company_linkedin_token' is ready.");

        await connection.end();
        console.log("🎉 Setup complete!");
        process.exit(0);

    } catch (error) {
        console.error("❌ Error setting up database:", error);
        process.exit(1);
    }
}

setupDatabase();