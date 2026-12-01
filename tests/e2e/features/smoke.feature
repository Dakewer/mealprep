Feature: Acceso inicial y proteccion de rutas en Deficcitto
  Como visitante de la aplicacion Deficcitto
  Quiero navegar a la pagina principal y verificar que las rutas privadas estan protegidas
  Para asegurar que la aplicacion web carga correctamente y exige autenticacion

  Scenario: La pagina principal carga correctamente
    Given que abro la ruta "/"
    Then el titulo de la pagina debe contener "Deficcitto"

  Scenario: Un visitante sin sesion que intenta entrar al dashboard es redirigido al login
    Given que abro la ruta "/dashboard"
    Then la URL debe contener "/auth/login"
    And debe verse el titulo del formulario "Bienvenido de vuelta"
