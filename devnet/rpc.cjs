async function rpc(method, params = [], timeout = 5000) {
  const response = await fetch(process.env.AGON_REGION === "as" ? "https://devnet-as.magicblock.app" : "https://devnet-eu.magicblock.app", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) throw Error("HTTP " + response.status);
  const result = await response.json();
  if (result.error) throw Error(JSON.stringify(result.error));
  return result.result;
}
module.exports = { rpc };
