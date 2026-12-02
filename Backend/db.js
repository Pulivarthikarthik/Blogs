const mysql = require('mysql2/promise');
const path = require('path');

// This tells the backend to look at the .env file inside your Database folder
require('dotenv').config({ path: path.join(__dirname, '../Database/.env') });

const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME, // This will be 'collab_blogs' based on your terminal success
});

module.exports = pool;