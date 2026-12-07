export type Response<T> = {
  status_code: number
  message: string | null
  result: T | null
}

