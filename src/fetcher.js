import { request } from './http.js'
import ProcessResult from './process-result.js'
import { RuntimeError } from './errors/runtime-error.js'
import Misc from './miscellaneous.js'
import logger from './logger.js'

const FINANCE_URL = 'https://finance.melroy.org/v1'
const EXPLORER_URL = 'https://bchexplorer.cash/api/v1'
const CHART_IMAGE_API_KEY = process.env.CHART_IMAGE_API_KEY || ''

/**
 * Fetches or calculates the data we need from all kind of sources
 */
export default class Fetcher {
  constructor(bitcoinCash, fulcrum) {
    this.bitcoinCash = bitcoinCash
    this.fulcrum = fulcrum
  }

  /**
   * How long does Bitcoin (Cash) exists (since first genesis block) and some other facts.
   * Sources:
   *  - https://explorer.bitcoinunlimited.info/block/000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f
   *  - https://explorer.bitcoinunlimited.info/block/000000000000000000651ef99cb9fcbe0dadde1d424bd9f15ff20136191a5eec
   *  - https://explorer.bitcoinunlimited.info/block/000000000000000000b3cfd73dbd87c5e6cae26d89a5956ee78193733f61340e
   * @returns message string
   */
  bitcoinAge() {
    const ageGenesis = Misc.timeDifference('2009-01-03T18:15:05.000Z') // Since creation of the genesis block
    const ageFork = Misc.timeDifference('2017-08-01T18:12:41.000Z') // Since creation of the Bitcoin cash fork
    const ageSubsidyBlock = Misc.timeDifference('2024-04-03T22:45:15.000Z') // Since first block of subsidy era #5 (4.125 BCH)
    return `Bitcoin \\(Cash\\) age: ${ageGenesis.years} years, ${ageGenesis.months} months, ${ageGenesis.days} days, since the [first mined block](https://bchexplorer.cash/block/000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f)\\.\n
Bitcoin Cash fork: ${ageFork.years} years, ${ageFork.months} months, ${ageFork.days} days, ago since the [first block after the hard fork](https://bchexplorer.cash/block/000000000000000000651ef99cb9fcbe0dadde1d424bd9f15ff20136191a5eec)\\.\n
First block of subsidy era \\#5: ${ageSubsidyBlock.years} years, ${ageSubsidyBlock.months} months, ${ageSubsidyBlock.days} days, since the [first block of 3\\.125 BCH coinbase payout](https://bchexplorer.cash/block/000000000000000000b3cfd73dbd87c5e6cae26d89a5956ee78193733f61340e)\\.`
  }

  /**
   * Retrieve Bitcoin status
   * @returns message
   */
  async bitcoinStatus() {
    let text = ''
    try {
      const networkResult = await this.bitcoinCash.getNetworkInfo()
      const nodeVersion = networkResult.subversion.toString().replaceAll('.', '\\.').replaceAll('(', '\\(').replaceAll(')', '\\)')
      const protocalVersion = networkResult.protocolversion.toString().replaceAll('.', '\\.')
      text += `
Bitcoin Cash node version: ${nodeVersion}
Protocol version: ${protocalVersion}
\n*Peer info*
Peers connected: ${networkResult.connections}`
    } catch (error) {
      logger.error(error)
      text += 'Error: Could not fetch network info\\!\n'
    }

    try {
      const peerResult = await this.bitcoinCash.getPeerInfo()
      text += '\nFirst three peers:'
      if (peerResult.length > 0) {
        let i
        for (i = 0; i < 3; i++) {
          const sendTime = Misc.printDate(new Date(peerResult[i].lastsend * 1000))
          const recieveTime = Misc.printDate(new Date(peerResult[i].lastrecv * 1000))
          const ping = parseFloat(peerResult[i].pingtime * 1000)
            .toFixed(2)
            .toString()
            .replace('.', '\\.')
          text += `
Ping: ${ping} ms
Last send: ${sendTime}
Last receive: ${recieveTime}
\\-\\-\\-`
        }
      } else {
        text += 'Warning: No peers connected\\.\\.\\.'
      }
    } catch (error) {
      logger.error(error)
      text += 'Error: Could not fetch peer info\\!\n'
    }
    return text
  }

  /**
   * Retrieve Bitcoin network details
   * @return message
   */
  async bitcoinNetworkInfo() {
    try {
      const result = await this.bitcoinCash.getNetworkInfo()
      const nodeVersion = result.version.toString().replaceAll('.', '\\.')
      const subVersion = result.subversion.toString().replaceAll('.', '\\.').replaceAll('(', '\\(').replaceAll(')', '\\)')
      const protocolVersion = result.protocolversion.toString().replaceAll('.', '\\.')
      const relayFee = result.relayfee.toString().replace('.', '\\.')
      let text = `
*Bitcoin Network Info*
Bitcoin cash node version: ${nodeVersion}
User\\-agent string: ${subVersion}
Protocol version: ${protocolVersion}
Connections: ${result.connections}
P2P active: ${result.networkactive}
Minimum relay fee:  ${relayFee} BCH/kB
Minimum charge: ${result.excessutxocharge} BCH
Networks:`
      const networks = result.networks
      for (let i = 0; i < networks.length; i++) {
        text += `
Name: ${networks[i].name}
Only net: ${networks[i].limited}
Reachable: ${networks[i].reachable}
\\-\\-\\-\\-\\-\\-\\-\\-\\-\\-\\-\\-\\-\\-\\-\\-\\-\\-\\-`
      }
      return text
    } catch (error) {
      // The Bitcoin cash node returns a 500 HTTP error code
      if (error.status === 500) {
        const message = error.body?.error?.message ?? error.body?.error
        if (typeof message === 'string') {
          return 'Error: ' + Misc.makeSafeMarkdownString(message)
        } else {
          logger.error(error)
          return 'Error: Something went wrong\\. '
        }
      } else {
        throw error // Re-throw error
      }
    }
  }

  /**
   * Retrieve Bitcoin Cash information
   * @returns message
   */
  async bitcoinInfo() {
    const blockchainResult = await this.bitcoinCash.getBlockChainInfo()
    const quote = await request(FINANCE_URL + '/cryptos/quote/BCH', {
      params: {
        quote_currency: 'USD'
      }
    })
    const miningResultLocal = await this.bitcoinCash.getMiningInfo()
    const miningResult = await request(FINANCE_URL + '/cryptos/mining/BCH')
    const bestBlockResult = await this.bitcoinCash.getBlock(blockchainResult.bestblockhash)
    if (miningResult) {
      return ProcessResult.bitcoinCashStats(blockchainResult, quote, miningResultLocal, miningResult, bestBlockResult)
    } else {
      return 'Mining data response was empty\\.'
    }
  }

  /**
   * Estimate the Bitcoin Cash fee
   */
  async bitcoinEstimateFee() {
    const estimateFee = await this.bitcoinCash.estimateFee()
    const fee = estimateFee.toString().replace('.', '\\.')
    return `Estimated fee: ${fee} BCH/kB`
  }

  /**
   * Retrieve Bitcoin trannsaction details
   * @param {String} hash Bitcoin transaction hash
   * @returns message
   */
  async bitcoinTransaction(hash) {
    try {
      // TODO: Retrieve inputs and outputs to determine fee & amounts
      const rawTransaction = await this.bitcoinCash.getRawTransaction(hash)
      const blockInfo = await this.bitcoinCash.getBlock(rawTransaction.blockhash)
      const transactionDate = Misc.printDate(new Date(rawTransaction.time * 1000))
      const text = `**Transaction details for [${hash}](${Misc.blockchainExplorerUrl()}/tx/${hash})**
Confirmations: ${rawTransaction.confirmations}
Date:  ${transactionDate}
In Block Height: [${blockInfo.height}](${Misc.blockchainExplorerUrl()}/block/${rawTransaction.blockhash}) with ${blockInfo.nTx} transactions`
      return text
    } catch (error) {
      // The Bitcoin cash node returns a 500 HTTP error code
      if (error.status === 500) {
        const message = error.body?.error?.message ?? error.body?.error
        if (typeof message === 'string') {
          return 'Error: ' + Misc.makeSafeMarkdownString(message)
        } else {
          logger.error(error)
          return 'Error: Something went wrong\\. '
        }
      } else {
        throw error // Re-throw error
      }
    }
  }

  /**
   * Retrieve Bitcoin block details
   * @param {String} hash Bitcoin block hash
   */
  async bitcoinBlock(hash) {
    try {
      const blockInfo = await this.bitcoinCash.getBlock(hash)
      const blockDate = Misc.printDate(new Date(blockInfo.time * 1000))
      const nextBlockText = blockInfo.nextblockhash
        ? `[${blockInfo.nextblockhash}](${Misc.blockchainExplorerUrl()}/block/${blockInfo.nextblockhash})`
        : 'N/A'
      const blockDifficulty = blockInfo.difficulty.toString().replace('.', '\\.')
      return `**Block details for: [${hash}](${Misc.blockchainExplorerUrl()}/block/${hash})**
Block Height: [${blockInfo.height}](${Misc.blockchainExplorerUrl()}/block/${hash})
Confirmations: ${blockInfo.confirmations}
Nr of transactions: ${blockInfo.nTx}
Block time: ${blockDate}
Difficulty: ${blockDifficulty}
Preview block hash: [${blockInfo.previousblockhash}](${Misc.blockchainExplorerUrl()}/block/${blockInfo.previousblockhash})
Next block hash: ${nextBlockText}`
    } catch (error) {
      // The Bitcoin cash node returns a 500 HTTP error code
      if (error.status === 500) {
        const message = error.body?.error?.message ?? error.body?.error
        if (typeof message === 'string') {
          return 'Error: ' + Misc.makeSafeMarkdownString(message)
        } else {
          logger.error(error)
          return 'Error: Something went wrong. '
        }
      } else {
        throw error // Re-throw error
      }
    }
  }

  /**
   * Retrieve latest Bitcoin Cash blocks
   * @return message
   */
  async bitcoinLatestBlocks() {
    const blocks = await request(EXPLORER_URL + '/blocks')
    if (blocks && Array.isArray(blocks) && blocks.length >= 8) {
      let returnData = '*Latest 8 blocks:*\n'
      for (let i = 0; i < 8; i++) {
        const block = blocks[i]
        const sizeKb = (block.size / 1000.0).toString().replace('.', '\\.')
        const poolName = 'extras' in block && 'pool' in block.extras && 'name' in block.extras.pool ? block.extras.pool.name : 'Unknown'
        const poolNameMarkdownSafe = poolName ? Misc.makeSafeMarkdownString(poolName.trim()) : 'Unknown'
        returnData += `• Height: [${block.height}](${Misc.blockchainExplorerUrl()}/block/${block.id}), Pool: ${poolNameMarkdownSafe}, TXs: ${block.tx_count}, Size: ${sizeKb} kB\n`
      }
      return returnData
    } else {
      return 'Something went wrong trying to receive the latest Bitcoin Cash blocks'
    }
  }

  /**
   * Retrieve latest Bitcoin Cash trnasactions
   * @return message
   */
  async bitcoinLatestTransactions() {
    const txs = await request(EXPLORER_URL + '/mempool/recent')
    if (txs && Array.isArray(txs) && txs.length >= 8) {
      let returnData = '*Latest 8 TXs:*\n'
      for (let i = 0; i < 8; i++) {
        const tx = txs[i]
        const txSmall = tx.txid.substring(0, 3) + '\\.\\.\\.' + tx.txid.substr(tx.txid.length - 3)
        const amount = Misc.printCurrencyWithoutSymbol(tx.value / 100000000.0, 5)
        const fee = Misc.printNumber(tx.fee / tx.size, 0, 2)
        returnData += `• TXID: [${txSmall}](${Misc.blockchainExplorerUrl()}/tx/${tx.txid}), Amount: ${amount} BCH, Fee: ${fee} sat/B\n`
      }
      return returnData
    } else {
      return 'Something went wrong trying to receive the latest Bitcoin Cash transactions'
    }
  }

  /**
   * Retrieve Bitcoin Cash address balance
   * @param {String} address Bitcoin Cash address
   * @return message
   */
  async bitcoinAddressBalance(address) {
    const result = await this.fulcrum.getBalance(address)
    if (result && 'confirmed' in result) {
      const confirmedBch = Misc.printCurrencyWithoutSymbol(result.confirmed / 100000000.0, 8)
      const unconfirmedBch = Misc.printCurrencyWithoutSymbol(result.unconfirmed / 100000000.0, 8)
      return `*Balance:* [${confirmedBch} BCH](${Misc.blockchainExplorerUrl()}/address/${address}) \\(unconfirmed: ${unconfirmedBch} BCH\\)`
    } else if (result && 'message' in result) {
      const errorMessage = Misc.makeSafeMarkdownString(result.message)
      return `Error while retrieving the balance: ${errorMessage}\\.`
    } else {
      return 'Something went wrong getting the balance. Please, try again\\.'
    }
  }

  /**
   * Show latest transactions on address
   * @param {String} hash Bitcoin address
   * @return message
   */
  async bitcoinTransactions(address) {
    // TODO ..
    return 'not yet implemented'
  }

  /**
   * Stream BCH/USD price updates from Coinbase GraphQL subscription endpoint.
   * The response is a multipart/mixed stream; each chunk may contain one or more
   * JSON payloads separated by boundary lines.
   * Calls onPrice(data) for every parsed latestPrice object received.
   * Resolves when the stream ends or maxDurationMs is reached, rejects on error.
   * @param {Function} onPrice Callback invoked with each latestPrice payload
   * @param {Number} [maxDurationMs=60000] Maximum time in ms to keep the stream open
   * @returns {Promise<void>}
   */
  async streamBchPrice(onPrice, maxDurationMs = 60000) {
    const query = {
      query:
        'subscription AssetPriceSubscriptionSubscription($input:LatestAssetPriceUpdatedInput!,$shouldUseUASFields:Boolean!){latestAssetPriceUpdated(input:$input){latestPrice{price,timestamp,percentChanges@skip(if:$shouldUseUASFields){hour,day,week,month,year,all},percentChangesV2@include(if:$shouldUseUASFields){hour,day,week,month,year,all},id}}}',
      operationName: 'AssetPriceSubscriptionSubscription',
      variables: {
        input: {
          assetUuid: '45f99e13-b522-57d7-8058-c57bf92fe7a3', // BCH
          quoteCurrency: 'USD'
        },
        shouldUseUASFields: false
      }
    }

    const stream = await request('https://www.coinbase.com/graphql/query?operationName=AssetPriceSubscriptionSubscription', {
      headers: {
        Accept: 'multipart/mixed;subscriptionSpec="1.0", application/json',
        Origin: 'https://www.coinbase.com',
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64; rv:149.0) Gecko/20100101 Firefox/149.0'
      },
      json: query,
      stream: true,
      timeout: 0
    })
    if (!stream) throw new Error('Coinbase response did not include a price stream')

    return new Promise((resolve, reject) => {
      let buffer = ''

      const timer = setTimeout(() => {
        stream.destroy()
        resolve()
      }, maxDurationMs)

      stream.on('data', (chunk) => {
        buffer += chunk.toString()
        const parts = buffer.split('\r\n')
        buffer = parts.pop()
        for (const part of parts) {
          const trimmed = part.trim()
          if (!trimmed || trimmed.startsWith('--') || trimmed.startsWith('Content-Type')) continue
          try {
            const parsed = JSON.parse(trimmed)
            const latestPrice = parsed?.payload?.data?.latestAssetPriceUpdated?.latestPrice
            if (latestPrice) {
              onPrice(latestPrice)
            }
          } catch (_) {
            // Not a JSON line, skip
          }
        }
      })

      stream.on('end', () => {
        clearTimeout(timer)
        resolve()
      })
      stream.on('error', (err) => {
        clearTimeout(timer)
        reject(err)
      })
    })
  }

  /**
   * Retrieve latest quote information and exchange rates (fiat + crypto).
   * @param {String} symbol Crypto symbol
   * @param {String} quoteSymbol (Optionally) Quote symbol (eg. USD, EUR, BTC, ADA)
   * @return message
   */
  async priceQuotes(symbol, quoteSymbol = null) {
    try {
      const rates = await request(FINANCE_URL + '/rates/' + symbol)
      if (rates) {
        return ProcessResult.priceOverview(symbol, rates, quoteSymbol)
      } else {
        return 'Empty API response'
      }
    } catch (error) {
      // JS-Finance returns a non 2xx error code
      if (typeof error.body?.detailed_message === 'string') {
        return 'Error: ' + Misc.makeSafeMarkdownString(error.body.detailed_message)
      } else if (error instanceof RuntimeError) {
        return 'Error: ' + Misc.makeSafeMarkdownString(error.message)
      } else {
        throw error // Re-throw error
      }
    }
  }

  /**
   * Retrieve latest detailed quote information and exchange rates (fiat + crypto).
   * @param {String} symbol Crypto symbol
   * @return message
   */
  async detailedPriceQuotes(symbol) {
    try {
      const rates = await request(FINANCE_URL + '/rates/' + symbol)
      if (rates) {
        return ProcessResult.detailedPriceOverview(symbol, rates)
      } else {
        return 'Empty API response'
      }
    } catch (error) {
      // JS-Finance returns a non 2xx error code
      if (typeof error.body?.detailed_message === 'string') {
        return 'Error: ' + Misc.makeSafeMarkdownString(error.body.detailed_message)
      } else if (error instanceof RuntimeError) {
        return 'Error: ' + Misc.makeSafeMarkdownString(error.message)
      } else {
        throw error // Re-throw error
      }
    }
  }

  /**
   * Retrieve dominance (%) data for crypto symbol.
   * @param {String} symbol Crypto symbol
   * @return message
   */
  async dominance(symbol) {
    try {
      const quote = await request(FINANCE_URL + '/cryptos/quote/' + symbol)
      if (quote) {
        return ProcessResult.dominance(symbol, quote)
      } else {
        return 'Empty API response'
      }
    } catch (error) {
      // JS-Finance returns a non 2xx error code
      if (typeof error.body?.detailed_message === 'string') {
        return 'Error: ' + Misc.makeSafeMarkdownString(error.body.detailed_message)
      } else if (error instanceof RuntimeError) {
        return 'Error: ' + Misc.makeSafeMarkdownString(error.message)
      } else {
        throw error // Re-throw error
      }
    }
  }

  /**
   * Retrieve latest market statistics
   * @param {String} symbol Crypto symbol
   * @return message
   */
  async marketStats(symbol) {
    try {
      const quote = await request(FINANCE_URL + '/cryptos/quote/' + symbol, {
        params: {
          quote_currency: 'USD'
        }
      })
      const meta = await request(FINANCE_URL + '/cryptos/meta/' + symbol)
      let rates = null
      try {
        rates = await request(FINANCE_URL + '/rates/' + symbol)
      } catch (err) {
        // Continue without exchange rates
        logger.error('(internal) Could not get exchange rates (symbol: ' + symbol + ') during marketStats(). With error: ' + err.message)
      }
      if (quote && meta) {
        // Note: rates could be an object containing the rates or null
        return ProcessResult.marketStats(symbol, quote, meta, rates)
      } else {
        return 'Empty API response'
      }
    } catch (error) {
      // JS-Finance returns a non 2xx error code
      if (typeof error.body?.detailed_message === 'string') {
        return 'Error: ' + Misc.makeSafeMarkdownString(error.body.detailed_message)
      } else if (error instanceof RuntimeError) {
        return 'Error: ' + Misc.makeSafeMarkdownString(error.message)
      } else {
        throw error // Re-throw error
      }
    }
  }

  /**
   * Giving you a generic market overview of the top 20 coins. We will remove tokens/stable coins from the list.
   * @return message
   */
  async marketOverview(limit = 20) {
    const removeCurrencySymbols = [
      'USDT',
      'USDC',
      'BUSD',
      'DAI',
      'SHIB',
      'UNI',
      'WBTC',
      'LEO',
      'FTT',
      'LINK',
      'CRO',
      'APE',
      'MANA',
      'SAND',
      'AXS',
      'QNT',
      'AAVE',
      'TUSD',
      'MKR',
      'OKB',
      'KCS',
      'USDP',
      'RUNE',
      'BTT',
      'CHZ',
      'GRT',
      'LDO',
      'USDD',
      'CRV'
    ]
    // Retrieve the limit size + the array size of the currency we filter out (eg. to be able to still have 20 items to return)
    const listingResults = await request(FINANCE_URL + '/cryptos', {
      params: {
        quote_currency: 'USD',
        limit: limit + removeCurrencySymbols.length
      }
    })
    // Filter-out the crypto currencies we don't want to list (like tokens and stable coins)
    const listingResultsFiltered = listingResults.filter((value) => {
      return !removeCurrencySymbols.includes(value.symbol)
    })
    // Limit the array
    if (listingResultsFiltered.length > limit) {
      listingResultsFiltered.splice(limit)
    }
    return ProcessResult.marketOverview(listingResultsFiltered)
  }

  /**
   * Giving you a detailed market overview of the top 25 tokens & coins
   * @return message
   */
  async detailedMarketOverview(limit = 25) {
    const listingResults = await request(FINANCE_URL + '/cryptos', {
      params: {
        quote_currency: 'USD',
        limit: limit
      }
    })
    return ProcessResult.detailedMarketOverview(listingResults)
  }

  /**
   * Retrieve TradingView chart
   * @param {String} symbol Crypto symbol
   * @param {String} quoteSymbol (Optionally) Quote symbol (eg. USD)
   * @param {String} exchange TradingView exchange
   * @return {Promise<Stream|string>} Image stream or chart error
   */
  async chartImage(symbol, quoteSymbol = 'USD', exchange = 'COINBASE') {
    try {
      const image = await request('https://api.chart-img.com/v2/tradingview/advanced-chart', {
        json: {
          symbol: exchange.toUpperCase() + ':' + (symbol + quoteSymbol).toUpperCase(),
          interval: '4h',
          theme: 'dark',
          width: 800,
          height: 600,
          format: 'png',
          override: { mainPaneHeight: 360, showVertGrid: true, showHorzGrid: true, showPriceLine: true, showSymbolLabelsAction: true },
          studies: [{ name: 'Volume', forceOverlay: true }, { name: 'Relative Strength Index' }, { name: 'MACD' }]
        },
        headers: { 'x-api-key': CHART_IMAGE_API_KEY },
        stream: true,
        streamContentType: 'image/png'
      })
      if (image) {
        let prefix = Buffer.alloc(0)
        for await (const chunk of image.iterator({ destroyOnReturn: false })) {
          prefix = Buffer.concat([prefix, chunk])
          if (prefix.length >= 8) break
        }
        if (prefix.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') {
          image.unshift(prefix)
          return image
        }
        image.destroy()
      }
      return 'Error: Chart provider did not return a PNG'
    } catch (error) {
      if (Array.isArray(error.body)) {
        const messages = error.body.map((issue) => issue?.msg).filter((message) => typeof message === 'string')
        if (messages.length) return 'Error: ' + Misc.makeSafeMarkdownString(messages.join('; '))
      }
      // Chart-img.com returns a non 2xx error code
      if (typeof error.body?.error === 'string') {
        return 'Error: ' + Misc.makeSafeMarkdownString(error.body.error)
      } else if (typeof error.body?.message === 'string') {
        return 'Error: ' + Misc.makeSafeMarkdownString(error.body.message)
      } else if (error.unexpectedContentType) {
        return 'Error: Chart provider did not return a PNG'
      } else if (error instanceof RuntimeError) {
        return 'Error: ' + Misc.makeSafeMarkdownString(error.message)
      } else {
        throw error // Re-throw error
      }
    }
  }
}
