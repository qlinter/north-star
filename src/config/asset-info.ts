import type { AssetConfig } from './assets.ts';

type PublicLink = { label: string; url: string };
export type AssetInfo = {
  summary: string;
  network: string;
  role: string;
  uses: string;
  links: PublicLink[];
  supply: {
    label: string;
    value: string;
    mechanism: string;
    allocation: { label: string; value: string }[];
    sources: PublicLink[];
  };
};

// Editorial facts are separate from immutable legacy workspace profiles and live observations.
// Primary evidence and review limits: docs/validation/source-maintenance.md.
export const assetInfo: Record<AssetConfig['slug'], AssetInfo> = {
  btc: {
    summary: '以点对点价值转移为核心的开放网络，通过工作量证明维护交易账本。',
    network: 'Bitcoin',
    role: '原生资产 · BTC',
    uses: '转账结算、支付交易费',
    links: [
      { label: '项目网站', url: 'https://bitcoin.org/en/' },
      { label: '开发文档', url: 'https://developer.bitcoin.org/' },
      { label: '区块浏览器 · mempool', url: 'https://mempool.space/' },
    ],
    supply: {
      label: '协议供给上限',
      value: '21,000,000 BTC',
      mechanism:
        '新区块补贴发行 BTC，补贴每 210,000 个区块减半。流通量采用行情供应商口径，不等于扣除遗失币后的可交易数量。',
      allocation: [
        { label: '发行对象', value: '新增 BTC 通过区块补贴分配给挖出有效区块的矿工。' },
        {
          label: '释放方式',
          value: '发行随区块发生，补贴每 210,000 个区块减半；不按日历月份解锁。',
        },
        {
          label: '流通边界',
          value: '已发行、可花费与实际可交易数量不同，遗失币无法从行情流通量中精确扣除。',
        },
      ],
      sources: [
        { label: 'Bitcoin 发行说明', url: 'https://bitcoin.org/en/faq#how-are-bitcoins-created' },
      ],
    },
  },
  eth: {
    summary: '支持智能合约和链上应用的开放网络，由质押验证者维护共识。',
    network: 'Ethereum',
    role: '原生资产 · ETH',
    uses: '支付 Gas、质押保护网络',
    links: [
      { label: '项目网站', url: 'https://ethereum.org/' },
      { label: '开发文档', url: 'https://ethereum.org/developers/docs/' },
      { label: '区块浏览器 · Etherscan', url: 'https://etherscan.io/' },
    ],
    supply: {
      label: '供给上限',
      value: '无固定上限',
      mechanism:
        '验证者奖励带来发行，交易基础费销毁减少供给。净变化取决于发行与销毁，不代表总量会一直增加或减少。',
      allocation: [
        {
          label: '创世分配',
          value:
            '2014 年销售公告设购买者份额，以及早期贡献者与基金会两个资金池；两个池各为销售数量的 9.9%，不是总供给的 9.9%。',
        },
        {
          label: '历史安排',
          value: '销售所得 ETH 在创世区块启动后才可使用；历史销售条款不代表当前发行规则。',
        },
        {
          label: '资料边界',
          value: '具体归属安排需另查；不能从历史销售条款推算统一的月度解锁表。',
        },
      ],
      sources: [
        {
          label: '创世销售与分配公告',
          url: 'https://blog.ethereum.org/2014/07/22/launching-the-ether-sale',
        },
        { label: '供给规则', url: 'https://ethereum.org/ethereum-vs-bitcoin/' },
        { label: '发行与销毁', url: 'https://ethereum.org/roadmap/merge/issuance/' },
      ],
    },
  },
  bnb: {
    summary: 'BNB Chain 的原生资产，为 BNB Smart Chain 等网络的使用与安全提供支持。',
    network: 'BNB Chain · BSC / opBNB',
    role: '原生资产 · BNB',
    uses: '支付 Gas、质押与委托',
    links: [
      { label: '项目网站', url: 'https://www.bnbchain.org/en' },
      { label: '开发文档', url: 'https://docs.bnbchain.org/' },
      { label: 'BSC 浏览器 · BscScan', url: 'https://bscscan.com/' },
    ],
    supply: {
      label: 'Auto-Burn 目标',
      value: '100,000,000 BNB',
      mechanism:
        '季度 Auto-Burn 与 BEP-95 实时手续费销毁减少供给。1 亿是 Auto-Burn 目标，不是最大供给或供给下限；BEP-95 可在达到目标后继续销毁。',
      allocation: [
        {
          label: '历史发行',
          value:
            '2017 年 ICO 向公众提供 1 亿 BNB，占当时初始供给的一半；该分配记录不表示现在的持有比例。',
        },
        {
          label: '网络迁移',
          value:
            '早期以 Ethereum 代币发行，现作为 BNB Chain 原生资产使用；迁移数量不能重复计入供给。',
        },
        {
          label: '后续变化',
          value: '质押奖励包含网络费用分配，不能直接当作新增发行；当前流通量以所选行情来源为准。',
        },
      ],
      sources: [
        { label: 'BNB 发行历史', url: 'https://www.binance.com/en/academy/articles/what-is-bnb' },
        { label: 'Auto-Burn 说明', url: 'https://www.bnbchain.org/en/blog/22nd-bnb-burn' },
        {
          label: 'BEP-95 机制',
          url: 'https://www.bnbchain.org/en/blog/introducing-bep-95-with-a-real-time-burning-mechanism',
        },
      ],
    },
  },
  sol: {
    summary: '面向链上应用的智能合约网络，通过权益证明维护共识，SOL 用于交易费与质押。',
    network: 'Solana',
    role: '原生资产 · SOL',
    uses: '支付交易费、质押保护网络',
    links: [
      { label: '项目网站', url: 'https://solana.com/' },
      { label: '开发文档', url: 'https://solana.com/docs' },
      { label: '区块浏览器 · Solana Explorer', url: 'https://explorer.solana.com/' },
    ],
    supply: {
      label: '供给机制',
      value: '持续发行',
      mechanism:
        '发行率按既定计划逐步下降，长期目标年通胀率为 1.5%；部分交易费销毁。该计划未设固定数量上限，当前发行率需另查网络数据。',
      allocation: [
        {
          label: '早期分配',
          value:
            '基金会 2020 年报告区分投资者、创始人、服务商、验证者、社区与基金会，以及 CoinList 拍卖份额。',
        },
        {
          label: '历史归属',
          value:
            '该报告披露 2021 年起的投资者与创始人释放安排；这里只记录历史规则，不推算当前剩余锁仓或下一次解锁量。',
        },
        {
          label: '持续发行',
          value: '质押奖励按 epoch 发放给验证者与委托账户；发行率与个人质押收益率不同。',
        },
      ],
      sources: [
        {
          label: '早期分配与归属报告',
          url: 'https://solana.com/news/solana-foundation-transparency-reports',
        },
        { label: '发行计划', url: 'https://solana.com/staking' },
        { label: '交易费与销毁', url: 'https://solana.com/docs/core/fees' },
      ],
    },
  },
  hype: {
    summary: 'Hyperliquid 的原生资产，连接链上交易系统 HyperCore 与智能合约环境 HyperEVM。',
    network: 'Hyperliquid · HyperCore / HyperEVM',
    role: '原生资产 · HYPE',
    uses: '质押保护网络、支付 HyperEVM Gas',
    links: [
      { label: '项目网站', url: 'https://hyperfoundation.org/' },
      { label: '项目文档', url: 'https://hyperliquid.gitbook.io/hyperliquid-docs' },
      { label: 'HyperCore 浏览器 · HypurrScan', url: 'https://hypurrscan.io/' },
    ],
    supply: {
      label: '创世公告最大供给',
      value: '1,000,000,000 HYPE',
      mechanism:
        '创世分配包含社区奖励与贡献者份额，代币随计划逐步释放；HyperEVM 手续费会销毁。公告上限不等于当前总量，未流通部分不能直接视为下一期解锁量。',
      allocation: [
        {
          label: '创世分配',
          value: '公告分配 31% 给创世参与者，分配时完全解锁；未分发部分转入未来奖励。',
        },
        { label: '社区储备', value: '38.888% 用于未来发行与社区奖励；公告未给出统一逐月释放表。' },
        {
          label: '贡献者归属',
          value:
            '23.8% 给当前及未来核心贡献者，创世后锁定一年；大部分归属在 2027–2028 年完成，部分持续更久。',
        },
        {
          label: '其他份额',
          value: '基金会预算 6%、社区资助 0.3%、HIP-2 0.012%；初始分配比例不是当前地址持仓。',
        },
      ],
      sources: [
        { label: '创世分配公告', url: 'https://hyperfnd.medium.com/hype-genesis-1830a4dc2e3f' },
        {
          label: 'HyperEVM 机制',
          url: 'https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/hyperevm',
        },
      ],
    },
  },
  aave: {
    summary: '部署于多个网络的非托管借贷协议，用户可存入资产赚取利息或抵押借款。',
    network: 'Ethereum ERC-20 · 多链协议部署',
    role: '治理代币 · AAVE',
    uses: '治理投票与委托、协议抵押资产',
    links: [
      { label: '项目网站', url: 'https://aave.com/' },
      { label: '代币文档', url: 'https://aave.com/docs/ecosystem/aave' },
      {
        label: 'Ethereum 代币合约 · Etherscan',
        url: 'https://etherscan.io/address/0x7Fc66500c84A76Ad7e9c93437bFc5Ac33E2DDaE9',
      },
    ],
    supply: {
      label: '初始代币总量',
      value: '16,000,000 AAVE',
      mechanism:
        '初始分配为 LEND 迁移 1300 万、生态储备 300 万。储备释放可改变流通量；DAO 回购代币进入生态储备，不自动销毁。多链桥接数量不可与 Ethereum 总量重复相加。',
      allocation: [
        {
          label: '代币迁移',
          value: '初始 1300 万 AAVE 用于 LEND 持有者迁移，兑换比例为 100 LEND 对 1 AAVE。',
        },
        {
          label: '生态储备',
          value: '初始 300 万 AAVE 分配给生态储备；当前余额、支出与初始分配数量分开核对。',
        },
        {
          label: '释放与回购',
          value: '储备用途受治理安排影响；回购进入储备，不据初始分配推算统一解锁日期或持币人分红。',
        },
      ],
      sources: [
        {
          label: '初始分配说明',
          url: 'https://governance.aave.com/t/welcome-to-aaves-governance-discussion/7',
        },
        { label: '代币与回购规则', url: 'https://aave.com/docs/ecosystem/aave' },
      ],
    },
  },
};
