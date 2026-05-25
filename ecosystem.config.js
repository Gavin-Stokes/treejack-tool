module.exports = {
  apps: [
    {
      name: 'treejack',
      script: 'index.js',
      cwd: './server',
      watch: false,
      env: {
        NODE_ENV: 'production',
        PORT: 3001,
      },
      // Restart if it crashes; don't restart if it exits cleanly (e.g. manual stop)
      autorestart: true,
      max_restarts: 10,
      restart_delay: 2000,
      // Log paths
      out_file: './logs/out.log',
      error_file: './logs/error.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
  ],
};
