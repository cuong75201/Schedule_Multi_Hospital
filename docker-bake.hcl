group "default" {
  targets = ["client", "server"]
}

variable "VITE_GOOGLE_CLIENT_ID" { }

target "client" {
  context    = "./client"
  dockerfile = "Dockerfile"
  target     = "prod"
  tags       = ["nguyluky/j2ee:latest"]

  args = {
    VITE_BASE_URL        = "/api"
    VITE_GOOGLE_CLIENT_ID = VITE_GOOGLE_CLIENT_ID
  }
}

target "server" {
  context    = "./server"
  dockerfile = "Dockerfile.api"
  target     = "prod"
  tags       = ["nguyluky/j2ee-server:latest"]
}
