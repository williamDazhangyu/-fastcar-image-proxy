module.exports = {
  apps: [
    {
      name: "image-proxy",
      script: "bin/image-proxy.cjs",
      cwd: __dirname,
      interpreter: "node",
      instances: 1,
      exec_mode: "fork",
      watch: false,
      autorestart: true,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production",
        IMAGE_PROXY_PORT: "3000",
        IMAGE_PROXY_HOST: "0.0.0.0",
        IMAGE_PROXY_HTTPS: "0",
      },
      error_file: "logs/pm2-error.log",
      out_file: "logs/pm2-out.log",
      log_date_format: "YYYY-MM-DD HH:mm:ss",
    },
  ],
};
