import { request } from './http.js'

export default class BitcoinCash {
  /**
   * Constructor
   * @param {string} bitcoindHost
   * @param {integer} bitcoindPort
   * @param {string} bitcoindRPCUser
   * @param {string} bitcoindRPCPass
   */
  constructor(bitcoindHost, bitcoindPort, bitcoindRPCUser, bitcoindRPCPass) {
    this.rpcUrl = 'http://' + bitcoindHost + ':' + bitcoindPort + '/'
    this.rpcHeaders = {
      Authorization: 'Basic ' + Buffer.from((bitcoindRPCUser ?? '') + ':' + (bitcoindRPCPass ?? '')).toString('base64')
    }
    this.rpcId = 'Crypto Bot'
  }

  async call(payload) {
    const response = await request(this.rpcUrl, { headers: this.rpcHeaders, json: payload, timeout: 100000 })
    return response.result
  }

  /*******************************
   * Bitcoin Cash Node methods   *
   *******************************/

  /**
   * Get peer node info from Bitcoin cash node (BCHN)
   *
   * @return {Promise} RPC result
   */
  getPeerInfo() {
    return this.call({
      method: 'getpeerinfo',
      params: []
    })
  }

  /**
   * Get blockchain info
   * @return {Promise} RPC result
   */
  getBlockChainInfo() {
    return this.call({
      jsonrpc: '1.0',
      id: this.rpcId,
      method: 'getblockchaininfo',
      params: []
    })
  }

  /**
   * Get network info from the core itself
   *
   * @return {Promise} RPC result (blocks, headers, bestblockhash, difficulty, mediantime, softforks)
   */
  getNetworkInfo() {
    return this.call({
      jsonrpc: '1.0',
      id: this.rpcId,
      method: 'getnetworkinfo',
      params: []
    })
  }

  /**
   * Get mining info from the BCHN itself
   *
   * @return {Promise} RPC result (blocks, difficulty, networkhashps)
   */
  getMiningInfo() {
    return this.call({
      jsonrpc: '1.0',
      id: this.rpcId,
      method: 'getmininginfo',
      params: []
    })
  }

  /**
   * Estimate BCH fee
   * @return {Promise} RPC result (fee)
   */
  estimateFee() {
    return this.call({
      jsonrpc: '1.0',
      id: this.rpcId,
      method: 'estimatefee'
    })
  }

  /**
   * Get raw transaction details (already decoded)
   * @param {String} hash Transaction hash
   * @return {Promise} RPC result
   */
  getRawTransaction(hash) {
    return this.call({
      jsonrpc: '1.0',
      id: this.rpcId,
      method: 'getrawtransaction',
      params: [hash, true]
    })
  }

  /**
   * Get block (decoded verbosity 1)
   * @param {String} hash Block header hash
   * @return {Promise} RPC result
   */
  getBlock(hash) {
    return this.call({
      jsonrpc: '1.0',
      id: this.rpcId,
      method: 'getblock',
      params: [hash]
    })
  }
}
