const { connectPostgres } = require("./postgres");

module.exports = { connectDatabase: connectPostgres };
