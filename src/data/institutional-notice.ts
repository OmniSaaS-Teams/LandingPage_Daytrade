export const institutionalNotice = {
  title: "Comunicado BMP — Transferência de saldos",
  summary: [
    "Se você tem saldo em uma conta BMP, preencha o formulário correspondente ao seu tipo de conta, assine eletronicamente pelo gov.br e envie o formulário com a documentação pelo e-mail indicado nas orientações de transferência.",
    "Use como conta de origem a conta BMP onde estão os recursos. A conta de destino deve ter a mesma titularidade da conta BMP. Se você tem uma Conta Movimento e uma Conta Escrow, preencha um formulário para cada conta.",
  ],
  documentationHeading: "Documentação por tipo de conta",
  accounts: [
    {
      title: "Pessoa física",
      icon: "person" as const,
      documents: [
        "CPF.",
        "RG ou CNH.",
        "Formulário de transferência preenchido e assinado eletronicamente pelo gov.br.",
      ],
    },
    {
      title: "Pessoa jurídica — Conta Movimento",
      icon: "business" as const,
      documents: [
        "Documentação da empresa com CNPJ.",
        "Última alteração ou consolidação do contrato social, ou estatuto social e ata de eleição da diretoria.",
        "Certidão Simplificada da Junta Comercial, emitida há até 90 dias.",
        "Documentos dos representantes legais.",
        "Procuração com firma reconhecida, quando aplicável.",
        "Contrato da conta devidamente assinado.",
      ],
    },
    {
      title: "Conta Escrow",
      icon: "escrow" as const,
      introduction: "Preencha o formulário específico da Conta Escrow e envie todos os documentos exigidos para a Conta Movimento, além dos seguintes comprovantes da operação e da origem dos valores:",
      documents: [
        "Documentos da estrutura da operação, como cessão de crédito ou garantia fiduciária.",
        "Termos de cessão e calendário de pagamentos, quando aplicável.",
        "Comprovante de pagamento da cessão, quando aplicável.",
        "Comprovação da titularidade econômica dos recursos.",
        "Extratos ou relatórios que demonstrem o fluxo da operação.",
      ],
    },
  ],
  documentInstructions: "Envie a documentação completa e legível, com as assinaturas eletrônicas feitas pelo gov.br.",
  payments: {
    title: "Pagamentos de operações do Grupo Daytrade e da DTI Digital",
    instructions: "Para pagamentos relacionados a operações com os fundos do Grupo Daytrade e da DTI Digital, siga a orientação do comunicado vigente e evite usar o BMP.",
    contactInstructions: "Se você já fez um pagamento pelo BMP, fale com a equipe de Cobrança pelo e-mail",
    email: "diretoria@daytradeinvest.com.br",
  },
  signature: "Diretoria do Grupo Daytrade",
  officialAct: {
    label: "Consultar ato oficial do Banco Central",
    href: "https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Ato%20do%20Presidente&numero=1396",
  },
  reopenButtonLabel: "Ler comunicado",
  closeButtonLabel: "Entendi",
};
