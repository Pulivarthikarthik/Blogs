// Backend/utils/dbOperations.js
const pool = require('../db');

const operations = {
    /**
     * Helper for database queries
     * @param {string} sql - SQL query string
     * @param {Array} params - Query parameters
     * @returns {Promise<any>}
     */
    query: async (sql, params) => {
        return await pool.query(sql, params);
    }
};

module.exports = operations;
