# Prismar Suite

### Tecnologias instaladas
- TanStack Query: evita repetir consultas, administra caché y facilita actualizar datos después de operaciones.

- React Router: permite tener rutas como /empresas, /usuarios, /productos y /pedidos, con layouts y control de sesión.

- Zod: valida que los datos cumplan las reglas antes de enviarlos. No sustituye las restricciones SQL.

- React Hook Form: facilita formularios complejos sin llenar los componentes de estados.

- Sonner: permite mostrar mensajes de éxito, errores y advertencias.

- Lucide React: iconos consistentes para todo el sistema.

- date-fns: tratamiento de fechas sin implementar funciones manualmente.

- libphonenumber-js : estandarizacion de los numeros telefonicos.


### Descripción General

Prismar Suite es una aplicación web empresarial desarrollada para Prismar, diseñada como sistema de gestión interna que centraliza el 100% de procesos administrativos de la empresa (la administración de productos, pedidos de clientes, cuentas bancarias y finanzas). El sistema implementa una arquitectura basada en roles con seguridad empresarial y optimizaciones avanzadas para minimizar costos.

### Propósito del Proyecto
 
- **Digitalización completa de procesos** empresariales tradicionales de Prismar
- **Reducción de errores logisticos** en gestión de pedidos y finanzas de la empresa
- **Control financiero** con seguimiento de pagos y estados de entrega

---
### 📦 Gestión de Productos (Sistema de 3 Componentes)

#### 1. **Empresas / Colegios**
- Creación y gestión de instituciones afiliadas
- Vinculación directa con productos y pedidos
- Especialmente diseñado para uniformes escolares con diseños específicos por institución

#### 2. **Tipos de Prenda / Productos**
- Sistema de **medidas personalizables** por tipo de prenda
- Mapas de medidas reutilizables (ej: Vestido usa "Largo", "Caderas", "Hombros")
- Asignación dinámica de medidas según el tipo de producto en pedidos

#### 3. **Unidades de Medida / Tallas**
- Gestión de múltiples tallas dentro de un solo producto
- **Precios variables** por talla/unidad de medida
- Elimina la necesidad de crear productos duplicados por talla

---
### 🛒 Gestión Avanzada de Pedidos

- **Información del cliente** con validación y estandarización de números telefónicos
- **Selector inteligente de productos** con filtros por colegio y tipo de prenda
- **Toma de medidas personalizadas** por producto según el tipo de prenda
- **Sistema de borradores** para pedidos incompletos
- **Cálculo automático** de estados de pago
- **Seguimiento de entrega** con contador de días restantes/atrasados
- **Múltiples productos** por pedido con tallas y medidas independientes
- **Comprobantes de pago** con gestión de archivos

---
### 💰 Gestión Financiera

- **Cuentas bancarias** múltiples para diferentes operaciones de finanzas
- **Pagos registrados** con asignación a cuenta bancaria específica
- **Resumen financiero** con barra de progreso de pagos
- **Historial de transacciones** por pedido

---
### 🏠 Dashboard Principal

- Calendario semanal de pedidos
- Resúmenes financieros
- Sistema de notificaciones (mediante Cloud Functions)



### Estructura RBAC

El sistema implementa 4 roles principales con permisos granulares:

| Rol | Responsabilidades |
|-----|-------------------|
| **Admin** | Control total del sistema, gestión de usuarios |
| **Manager** | Administración de productos, pedidos y finanzas |
| **Tienda** | Gestión de pedidos y productos |
| **Contabilidad** | Administración de cuentas y pagos |


| Users                      | Admin   | Other Users |          
| :---:                     | :---:   |   :---:     |     
| CREATE                    | ✔️      |   ✖️       |                        
| READ                      | ✔️      |   ✖️       |            
| UPDATE                    | ✔️      |   ✖️       |
| DELETE                    | ✔️      |   ✖️       |


 
Tipo de Prenda                      | Admin   | Manager     | Tienda |    Contabilidad       
| :---:                     | :---:   |   :---:     | :---:  |  :---:
| CREATE                    | ✔️      |   ✔️       |  ✖️    |    ✖️               
| READ                      | ✔️      |   ✔️       |  ✖️    |    ✖️   
| UPDATE                    | ✔️      |   ✔️       |  ✖️    |   ✖️
| DELETE                    | ✔️      |   ✔️       |  ✖️    |   ✖️



| Colegio                      | Admin   | Manager     | Tienda |   Contabilidad       
| :---:                     | :---:   |   :---:     | :---:  |   :---:
| CREATE                    | ✔️      |   ✔️       |  ✖️    |   ✖️               
| READ                      | ✔️      |   ✔️       |  ✖️    |   ✖️   
| UPDATE                    | ✔️      |   ✔️       |  ✖️    |   ✖️
| DELETE                    | ✔️      |   ✔️       |  ✖️    |   ✖️



| Producto                      | Admin   | Manager     | Tienda |   Contabilidad       
| :---:                     | :---:   |   :---:     | :---:  |   :---:
| CREATE                    | ✔️      |   ✔️       |  ✖️    |   ✖️               
| READ                      | ✔️      |   ✔️       |  ✔️    |   ✖️   
| UPDATE                    | ✔️      |   ✔️       |  ✔️    |   ✖️
| DELETE                    | ✔️      |   ✔️       |  ✖️    |   ✖️


| Pedidos                      | Admin   | Manager     | Tienda |   Contabilidad       
| :---:                     | :---:   |   :---:     | :---:  |   :---:
| CREATE                    | ✔️      |   ✔️       |  ✔️    |   ✖️               
| READ                      | ✔️      |   ✔️       |  ✔️    |   ✖️   
| UPDATE                    | ✔️      |   ✔️       |  ✔️    |   ✖️
| DELETE                    | ✔️      |   ✔️       |  ✖️    |   ✖️


| Contabilidad                      | Admin   | Manager     | Tienda |   Contabilidad       
| :---:                     | :---:   |   :---:     | :---:  |   :---:
| CREATE                    | ✔️      |   ✔️       |  ✖️    |   ✔️               
| READ                      | ✔️      |   ✔️       |  ✖️    |   ✔️   
| UPDATE                    | ✔️      |   ✔️       |  ✖️    |   ✔️
| DELETE                    | ✔️      |   ✔️       |  ✖️    |   ✔️
