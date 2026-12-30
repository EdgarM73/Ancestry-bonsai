/** Ersetzt im Worker „node:util“. */
export const promisify = (action: (...args: any[]) => void) => (...args: unknown[]): Promise<any> =>
  new Promise((resolve, reject) => action(...args, (error: Error | null, result: unknown) =>
    error ? reject(error) : resolve(result)))
