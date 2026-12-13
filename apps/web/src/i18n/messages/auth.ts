import { defineMessages } from '../define'

// Log in, sign up, enter as a guest, and the errors the server actions return.
export const auth = defineMessages(
  {
    fields: {
      name: 'Nome',
      email: 'E-mail',
      password: 'Senha',
      emailPlaceholder: 'voce@exemplo.com',
      namePlaceholder: 'Garry Kasparov',
    },
    validation: {
      email: 'Informe um e-mail válido.',
      passwordRequired: 'A senha é obrigatória.',
      passwordShort: 'A senha precisa ter no mínimo 8 caracteres.',
      nameRequired: 'O nome é obrigatório.',
    },
    login: {
      title: 'Entrar',
      lead: 'Suas lições, revisões e sequência continuam onde você parou.',
      submit: 'Entrar',
      noAccount: 'Não tem uma conta?',
      createOne: 'Crie uma',
    },
    register: {
      title: 'Criar conta',
      lead: 'Com uma conta, o progresso e as revisões ficam salvos em qualquer aparelho.',
      submit: 'Criar conta',
      hasAccount: 'Já tem uma conta?',
      login: 'Entrar',
    },
    guest: {
      enter: 'Entrar como visitante',
      or: 'ou',
      note: 'Entra na hora, sem e-mail. O progresso fica só neste navegador.',
    },
    errors: {
      fillAll: 'Preencha todos os campos.',
      emailTaken: 'Este e-mail já está em uso.',
      registerFailed: 'Não foi possível criar a conta.',
      emailAndPassword: 'Informe e-mail e senha.',
      invalidCredentials: 'Credenciais inválidas.',
      loginFailed: 'Não foi possível entrar.',
      tooManyGuests: 'Muitas visitas seguidas. Tente de novo em um minuto.',
      guestFailed: 'Não foi possível entrar como visitante.',
    },
  },
  {
    en: {
      fields: {
        name: 'Name',
        email: 'E-mail',
        password: 'Password',
        emailPlaceholder: 'you@example.com',
        namePlaceholder: 'Garry Kasparov',
      },
      validation: {
        email: 'Enter a valid e-mail address.',
        passwordRequired: 'Enter your password.',
        passwordShort: 'The password must be at least 8 characters long.',
        nameRequired: 'Enter your name.',
      },
      login: {
        title: 'Log in',
        lead: 'Your lessons, reviews and streak pick up where you left off.',
        submit: 'Log in',
        noAccount: 'No account yet?',
        createOne: 'Create one',
      },
      register: {
        title: 'Create account',
        lead: 'With an account, your progress and reviews are saved on any device.',
        submit: 'Create account',
        hasAccount: 'Already have an account?',
        login: 'Log in',
      },
      guest: {
        enter: 'Continue as guest',
        or: 'or',
        note: 'You are in right away, no e-mail. Your progress stays in this browser only.',
      },
      errors: {
        fillAll: 'Fill in all the fields.',
        emailTaken: 'This e-mail is already in use.',
        registerFailed: 'The account could not be created.',
        emailAndPassword: 'Enter your e-mail and password.',
        invalidCredentials: 'Wrong e-mail or password.',
        loginFailed: 'Could not log in.',
        tooManyGuests: 'Too many visits in a row. Try again in a minute.',
        guestFailed: 'Could not continue as a guest.',
      },
    },
    es: {
      fields: {
        name: 'Nombre',
        email: 'Correo electrónico',
        password: 'Contraseña',
        emailPlaceholder: 'tu@ejemplo.com',
        namePlaceholder: 'Garry Kasparov',
      },
      validation: {
        email: 'Escribe un correo electrónico válido.',
        passwordRequired: 'La contraseña es obligatoria.',
        passwordShort: 'La contraseña debe tener al menos 8 caracteres.',
        nameRequired: 'El nombre es obligatorio.',
      },
      login: {
        title: 'Entrar',
        lead: 'Tus lecciones, repasos y racha siguen donde los dejaste.',
        submit: 'Entrar',
        noAccount: '¿No tienes cuenta?',
        createOne: 'Crea una',
      },
      register: {
        title: 'Crear cuenta',
        lead: 'Con una cuenta, tu progreso y tus repasos quedan guardados en cualquier dispositivo.',
        submit: 'Crear cuenta',
        hasAccount: '¿Ya tienes cuenta?',
        login: 'Entrar',
      },
      guest: {
        enter: 'Entrar como invitado',
        or: 'o',
        note: 'Entras al instante, sin correo. Tu progreso queda solo en este navegador.',
      },
      errors: {
        fillAll: 'Completa todos los campos.',
        emailTaken: 'Este correo ya está en uso.',
        registerFailed: 'No se pudo crear la cuenta.',
        emailAndPassword: 'Escribe tu correo y tu contraseña.',
        invalidCredentials: 'Correo o contraseña incorrectos.',
        loginFailed: 'No se pudo entrar.',
        tooManyGuests: 'Demasiadas visitas seguidas. Vuelve a intentarlo en un minuto.',
        guestFailed: 'No se pudo entrar como invitado.',
      },
    },
  },
)
