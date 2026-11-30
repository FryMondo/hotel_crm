const { getPool } = require('../db/pool');

module.exports = {
  query(sql, params, callback) {
    if (typeof params === 'function') {
      callback = params;
      params = undefined;
    }

    const promise =
      params === undefined
        ? getPool().query(sql)
        : getPool().query(sql, params);

    if (typeof callback === 'function') {
      promise
        .then(([rows]) => callback(null, rows))
        .catch((err) => callback(err));
      return;
    }

    return promise;
  },
};
