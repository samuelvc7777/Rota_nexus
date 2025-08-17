import { onDocumentCreated, onDocumentUpdated } from "firebase-functions/v2/firestore";
import { https } from "firebase-functions/v2";
import { setGlobalOptions } from "firebase-functions/v2";
import { getMessaging } from "firebase-admin/messaging";
import { getFirestore } from "firebase-admin/firestore";
import { initializeApp } from "firebase-admin/app";
import { logger } from "firebase-functions";
import { Client } from "@googlemaps/google-maps-services-js";

// âœ… FORÃ‡A REGIÃƒO PARA TODAS AS FUNCTIONS + INSTÃ‚NCIAS MÃNIMAS
setGlobalOptions({
    region: "us-central1",
    maxInstances: 15,    // âœ… DENTRO DA QUOTA
    memory: "256MiB"
});

initializeApp();

const GOOGLE_MAPS_API_KEY = "AIzaSyApgAHsLapR5jTlplkFylm72k-2rZaGePo";
const client = new Client({});
const db = getFirestore();
const DRIVER_TIMEOUT_MS = 30000; // 30 segundos

// ===================================================================
// FUNÃ‡ÃƒO PARA CALCULAR DISTÃ‚NCIA ENTRE DOIS PONTOS (HAVERSINE)
// ===================================================================
function calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371; // Raio da Terra em km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // DistÃ¢ncia em km
}

// ===================================================================
// âœ… FUNÃ‡ÃƒO DE CÃLCULO DE ROTA USANDO APENAS COORDENADAS
// ===================================================================
async function calculateRouteInfo(driverCoordinates, storeCoordinates, customerCoordinates) {
    try {
        logger.log("ðŸ—ºï¸ Calculando rota com COORDENADAS:");
        logger.log(`   Motoboy: ${driverCoordinates.latitude}, ${driverCoordinates.longitude}`);
        logger.log(`   Loja: ${storeCoordinates.latitude}, ${storeCoordinates.longitude}`);
        logger.log(`   Cliente: ${customerCoordinates.latitude}, ${customerCoordinates.longitude}`);

        // âœ… VERIFICAR SE TODAS AS COORDENADAS SÃƒO VÃLIDAS
        if (!driverCoordinates || !driverCoordinates.latitude || !driverCoordinates.longitude ||
            !storeCoordinates || !storeCoordinates.latitude || !storeCoordinates.longitude ||
            !customerCoordinates || !customerCoordinates.latitude || !customerCoordinates.longitude) {
            logger.warn("âš ï¸ Coordenadas invÃ¡lidas ou vazias");
            return {
                distance: "Coordenadas invÃ¡lidas",
                estimatedTime: "N/A",
                breakdown: {
                    driverToStore: { distance: "N/A", time: "N/A" },
                    storeToCustomer: { distance: "N/A", time: "N/A" }
                }
            };
        }

        // âœ… VERIFICAR SE API KEY ESTÃ VÃLIDA
        if (!GOOGLE_MAPS_API_KEY || GOOGLE_MAPS_API_KEY.length < 20) {
            logger.warn("âš ï¸ API Key invÃ¡lida ou nÃ£o configurada");
            return {
                distance: "API nÃ£o configurada",
                estimatedTime: "N/A",
                breakdown: {
                    driverToStore: { distance: "N/A", time: "N/A" },
                    storeToCustomer: { distance: "N/A", time: "N/A" }
                }
            };
        }

        // âœ… USAR APENAS COORDENADAS (NUNCA ENDEREÃ‡O TEXTO)
        const driverLatLng = `${driverCoordinates.latitude},${driverCoordinates.longitude}`;
        const storeLatLng = `${storeCoordinates.latitude},${storeCoordinates.longitude}`;
        const customerLatLng = `${customerCoordinates.latitude},${customerCoordinates.longitude}`;

        logger.log(`ðŸ“ Origins: [${driverLatLng}]`);
        logger.log(`ðŸ“ Destinations: [${storeLatLng}, ${customerLatLng}]`);

        const response = await client.distancematrix({
            params: {
                origins: [driverLatLng], // âœ… COORDENADAS PURAS
                destinations: [storeLatLng, customerLatLng], // âœ… COORDENADAS PURAS
                key: GOOGLE_MAPS_API_KEY,
                units: "metric",
                mode: "driving",
                language: "pt-BR",
                region: "br"
            }
        });

        // âœ… VERIFICAR RESPOSTA DA API
        if (response.data.status !== 'OK') {
            logger.error(`âŒ API retornou status: ${response.data.status}`);
            return {
                distance: `API Error: ${response.data.status}`,
                estimatedTime: "N/A",
                breakdown: {
                    driverToStore: { distance: "N/A", time: "N/A" },
                    storeToCustomer: { distance: "N/A", time: "N/A" }
                }
            };
        }

        const elements = response.data.rows[0].elements;

        if (!elements || elements.length < 2) {
            logger.error("âŒ Resposta invÃ¡lida da API Google Maps");
            return {
                distance: "Resposta invÃ¡lida",
                estimatedTime: "N/A",
                breakdown: {
                    driverToStore: { distance: "N/A", time: "N/A" },
                    storeToCustomer: { distance: "N/A", time: "N/A" }
                }
            };
        }

        const toStore = elements[0];
        const toCustomer = elements[1];

        // âœ… VERIFICAR SE AMBAS AS ROTAS SÃƒO VÃLIDAS
        if (toStore.status !== 'OK') {
            logger.error(`âŒ Erro rota motoboy->loja: ${toStore.status}`);
            return {
                distance: `Rota invÃ¡lida: ${toStore.status}`,
                estimatedTime: "N/A",
                breakdown: {
                    driverToStore: { distance: "N/A", time: "N/A" },
                    storeToCustomer: { distance: "N/A", time: "N/A" }
                }
            };
        }

        if (toCustomer.status !== 'OK') {
            logger.error(`âŒ Erro rota loja->cliente: ${toCustomer.status}`);
            return {
                distance: `Rota invÃ¡lida: ${toCustomer.status}`,
                estimatedTime: "N/A",
                breakdown: {
                    driverToStore: { distance: toStore.distance?.text || "N/A", time: toStore.duration?.text || "N/A" },
                    storeToCustomer: { distance: "N/A", time: "N/A" }
                }
            };
        }

        const toStoreDistance = toStore.distance?.value || 0;
        const toStoreTime = toStore.duration?.value || 0;
        const toCustomerDistance = toCustomer.distance?.value || 0;
        const toCustomerTime = toCustomer.duration?.value || 0;

        const totalDistanceMeters = toStoreDistance + toCustomerDistance;
        const totalTimeSeconds = toStoreTime + toCustomerTime;

        const totalDistanceKm = (totalDistanceMeters / 1000).toFixed(1);
        const totalTimeMinutes = Math.ceil(totalTimeSeconds / 60);

        const result = {
            distance: `${totalDistanceKm} km`,
            estimatedTime: `${totalTimeMinutes} min`,
            breakdown: {
                driverToStore: {
                    distance: toStore.distance?.text || "N/A",
                    time: toStore.duration?.text || "N/A"
                },
                storeToCustomer: {
                    distance: toCustomer.distance?.text || "N/A",
                    time: toCustomer.duration?.text || "N/A"
                }
            }
        };

        logger.log("âœ… CÃ¡lculo com COORDENADAS concluÃ­do:", result);
        return result;

    } catch (error) {
        logger.error(`âŒ Erro no cÃ¡lculo de rota: ${error.message}`);
        return {
            distance: `Erro: ${error.message}`,
            estimatedTime: "N/A",
            breakdown: {
                driverToStore: { distance: "N/A", time: "N/A" },
                storeToCustomer: { distance: "N/A", time: "N/A" }
            }
        };
    }
}

// ===================================================================
// BUSCAR MOTOBOYS ONLINE COM COORDENADAS
// ===================================================================
async function getOnlineDrivers() {
    try {
        logger.log("ðŸ” Buscando motoboys online...");

        const driversSnapshot = await db.collection('motorcycleDrivers')
            .where('workInfo.isActive', '==', true)
            .where('workInfo.status', '==', 'available')
            .get();

        if (driversSnapshot.empty) {
            logger.warn("âŒ Nenhum motoboy online encontrado");
            return [];
        }

        const onlineDrivers = [];
        driversSnapshot.forEach(doc => {
            const driverData = doc.data();

            if (driverData.fcmToken) {
                const location = driverData.location?.address || "LocalizaÃ§Ã£o nÃ£o disponÃ­vel";
                const coordinates = {
                    latitude: driverData.location?.latitude,
                    longitude: driverData.location?.longitude
                };

                // âœ… VALIDAR COORDENADAS OBRIGATÃ“RIAS
                if (coordinates.latitude && coordinates.longitude &&
                    !isNaN(coordinates.latitude) && !isNaN(coordinates.longitude)) {
                    logger.log(`ðŸ‘¤ Driver: ${driverData.personalInfo?.name}`);
                    logger.log(`ðŸ“ Coordenadas: ${coordinates.latitude}, ${coordinates.longitude}`);

                    onlineDrivers.push({
                        id: doc.id,
                        data: driverData,
                        token: driverData.fcmToken,
                        location: location, // âœ… APENAS PARA EXIBIÃ‡ÃƒO
                        name: driverData.personalInfo?.name || "Motoboy",
                        coordinates: coordinates // âœ… USADO PARA CÃLCULOS
                    });
                } else {
                    logger.warn(`âš ï¸ Driver ${doc.id} nÃ£o tem coordenadas vÃ¡lidas: ${JSON.stringify(coordinates)}`);
                }
            } else {
                logger.warn(`âš ï¸ Driver ${doc.id} nÃ£o tem FCM token vÃ¡lido`);
            }
        });

        logger.log(`âœ… Total: ${onlineDrivers.length} motoboys online com coordenadas vÃ¡lidas`);
        return onlineDrivers;

    } catch (error) {
        logger.error("âŒ Erro ao buscar motoboys online:", error);
        return [];
    }
}

// ===================================================================
// âœ… GEOCODIFICAR ENDEREÃ‡O PARA COORDENADAS (PARA LOJA/CLIENTE)
// ===================================================================
async function geocodeAddress(address) {
    try {
        if (!address || !GOOGLE_MAPS_API_KEY || GOOGLE_MAPS_API_KEY.length < 20) {
            logger.warn("âš ï¸ EndereÃ§o ou API Key invÃ¡lidos para geocoding");
            return null;
        }

        logger.log(`ðŸ” Geocodificando: "${address}"`);

        const response = await client.geocode({
            params: {
                address: address,
                key: GOOGLE_MAPS_API_KEY,
                region: "br"
            }
        });

        if (response.data.status === 'OK' && response.data.results.length > 0) {
            const location = response.data.results[0].geometry.location;
            const result = {
                latitude: location.lat,
                longitude: location.lng
            };
            logger.log(`âœ… Geocoded: ${result.latitude}, ${result.longitude}`);
            return result;
        }

        logger.warn(`âš ï¸ Geocoding falhou para: ${address} (Status: ${response.data.status})`);
        return null;

    } catch (error) {
        logger.error(`âŒ Erro no geocoding: ${error.message}`);
        return null;
    }
}

// ===================================================================
// âœ… ORDENAR MOTOBOYS POR PROXIMIDADE USANDO COORDENADAS
// ===================================================================
async function sortDriversByProximity(drivers, storeAddress) {
    try {
        logger.log(`ðŸŽ¯ Ordenando ${drivers.length} motoboys por proximidade do restaurante`);

        // âœ… GEOCODIFICAR ENDEREÃ‡O DA LOJA PARA COORDENADAS
        const storeCoordinates = await geocodeAddress(storeAddress);

        if (!storeCoordinates) {
            logger.warn("âš ï¸ NÃ£o foi possÃ­vel geocodificar restaurante - usando ordem original");
            return drivers;
        }

        logger.log(`ðŸª Restaurante em: ${storeCoordinates.latitude}, ${storeCoordinates.longitude}`);

        // âœ… CALCULAR DISTÃ‚NCIA HAVERSINE PARA CADA MOTOBOY
        const driversWithDistance = drivers.map(driver => {
            const distance = calculateDistance(
                driver.coordinates.latitude,
                driver.coordinates.longitude,
                storeCoordinates.latitude,
                storeCoordinates.longitude
            );

            return {
                ...driver,
                distanceToStore: distance,
                storeCoordinates: storeCoordinates // âœ… GUARDAR PARA USO POSTERIOR
            };
        });

        // âœ… ORDENAR POR DISTÃ‚NCIA (MAIS PRÃ“XIMO PRIMEIRO)
        const sortedDrivers = driversWithDistance.sort((a, b) => {
            const result = a.distanceToStore - b.distanceToStore;
            logger.log(`ðŸ”¢ Comparando: ${a.name}(${a.distanceToStore.toFixed(2)}km) vs ${b.name}(${b.distanceToStore.toFixed(2)}km) = ${result}`);
            return result;
        });

        logger.log("ðŸ† Ordem FINAL por proximidade (MAIS PRÃ“XIMO PRIMEIRO):");
        sortedDrivers.forEach((driver, index) => {
            logger.log(`   ${index + 1}Âº - ${driver.name}: ${driver.distanceToStore.toFixed(2)} km`);
        });

        return sortedDrivers;

    } catch (error) {
        logger.error(`âŒ Erro ao ordenar por proximidade: ${error.message}`);
        return drivers;
    }
}

// ===================================================================
// âœ… ENVIAR NOTIFICAÃ‡ÃƒO COM COORDENADAS INCLUÃDAS
// ===================================================================
// ===================================================================
// ✅ ENVIAR NOTIFICAÇÃO COM COORDENADAS INCLUÍDAS - CORRIGIDO
// ===================================================================
async function sendNotification(driver, deliveryData, routeInfo, requestId) {
    try {
        let valorFormatado = "R$ 0,00";
        try {
            const valor = deliveryData.value || deliveryData.deliveryValue || "0";
            const numeroValor = parseFloat(valor.toString().replace(/[^\d.,]/g, '').replace(',', '.')) || 0;
            valorFormatado = `R$ ${numeroValor.toFixed(2).replace('.', ',')}`;
        } catch (e) {
            logger.error(`❌ Erro ao formatar valor: ${e.message}`);
        }

        const nomeRestaurante = deliveryData.restaurantName || deliveryData.restaurant || 'Restaurante';

        const payload = {
            token: driver.token,
            data: {
                title: "🚗 Nova Corrida Disponível!",
                body: `${nomeRestaurante} • ${valorFormatado}`,
                type: 'delivery_request',
                requestId: requestId,
                restaurantName: nomeRestaurante,
                deliveryValue: valorFormatado,
                value: deliveryData.value || "0",
                distance: routeInfo.distance,
                estimatedTime: routeInfo.estimatedTime,
                driverLatitude: driver.coordinates.latitude.toString(),
                driverLongitude: driver.coordinates.longitude.toString(),
                storeLatitude: driver.storeCoordinates?.latitude?.toString() || "",
                storeLongitude: driver.storeCoordinates?.longitude?.toString() || "",
                pickupAddress: deliveryData.storeAddress || '',
                deliveryAddress: deliveryData.customerAddress || '',
                driverLocation: driver.location,
                timestamp: Date.now().toString(),
                distanceToStore: driver.distanceToStore ? `${driver.distanceToStore.toFixed(1)} km` : "N/A"
            },
            android: {
                priority: 'high',
                data: { force_start: "true" }
            }
        };

        // Buscar coordenadas do cliente de múltiplas fontes
        let customerCoords = null;
        if (routeInfo && routeInfo.customerCoordinates) {
            customerCoords = routeInfo.customerCoordinates;
            logger.log(`🏠 Coordenadas cliente fonte: routeInfo`);
        } else if (deliveryData.customerCoordinates) {
            customerCoords = deliveryData.customerCoordinates;
            logger.log(`🏠 Coordenadas cliente fonte: deliveryData`);
        } else if (deliveryData.customerCoordinatesUsed) {
            customerCoords = deliveryData.customerCoordinatesUsed;
            logger.log(`🏠 Coordenadas cliente fonte: customerCoordinatesUsed`);
        }

        // Adicionar coordenadas do cliente ao payload, se existir
        if (customerCoords && customerCoords.latitude && customerCoords.longitude) {
            payload.data.customerLatitude = customerCoords.latitude.toString();
            payload.data.customerLongitude = customerCoords.longitude.toString();
            logger.log(`✅ Coordenadas do cliente ADICIONADAS ao FCM: ${customerCoords.latitude}, ${customerCoords.longitude}`);
        } else {
            logger.warn(`❌ Coordenadas do cliente NÃO encontradas para envio FCM`);
            logger.warn(`   routeInfo.customerCoordinates: ${JSON.stringify(routeInfo?.customerCoordinates)}`);
            logger.warn(`   deliveryData.customerCoordinates: ${JSON.stringify(deliveryData?.customerCoordinates)}`);
            logger.warn(`   deliveryData.customerCoordinatesUsed: ${JSON.stringify(deliveryData?.customerCoordinatesUsed)}`);
        }

        const response = await getMessaging().send(payload);
        logger.log(`✅ Notificação enviada para ${driver.name} (${driver.distanceToStore?.toFixed(1)} km do restaurante)`);
        logger.log(`📍 Coordenadas incluídas na notificação`);
        return true;

    } catch (error) {
        logger.error(`❌ Erro ao enviar notificação para ${driver.name}: ${error.message}`);
        return false;
    }
}


// ===================================================================
// SELECIONAR PRÃ“XIMO MOTOBOY DISPONÃVEL
// ===================================================================
function selectNextAvailableDriver(drivers, attempts) {
    const triedIds = Array.isArray(attempts) ? attempts.map(a => a.riderId) : [];

    logger.log(`ðŸ” IDs jÃ¡ tentados: [${triedIds.join(', ')}]`);
    logger.log(`ðŸ“‹ Lista de drivers disponÃ­veis:`);
    drivers.forEach((driver, index) => {
        const tried = triedIds.includes(driver.id) ? "âŒ JÃ TENTADO" : "âœ… DISPONÃVEL";
        logger.log(`   ${index + 1}Âº - ${driver.name} (${driver.distanceToStore?.toFixed(2)}km) ${tried}`);
    });

    const nextDriver = drivers.find(driver => !triedIds.includes(driver.id));

    if (nextDriver) {
        logger.log(`âœ… SELECIONADO: ${nextDriver.name} (${nextDriver.distanceToStore?.toFixed(2)}km) - MAIS PRÃ“XIMO DISPONÃVEL`);
    } else {
        logger.log(`âŒ Nenhum driver disponÃ­vel - todos jÃ¡ foram tentados`);
    }

    return nextDriver;
}

// ===================================================================
// âœ… TENTAR NOTIFICAR PRÃ“XIMO MOTOBOY (USANDO COORDENADAS)
// ===================================================================
// ===================================================================
// âœ… TENTAR NOTIFICAR PRÃ“XIMO MOTOBOY (USANDO COORDENADAS) - CONTINUAÃ‡ÃƒO
// ===================================================================
async function tryNotifyDriver(requestId, deliveryData, drivers, attempts) {
    const nextDriver = selectNextAvailableDriver(drivers, attempts);

    if (!nextDriver) {
        logger.warn("âŒ Todos motoboys foram tentados");
        await db.collection("delivery_requests").doc(requestId).update({
            status: "no_drivers_available",
            processedAt: new Date(),
            attempts,
            totalDriversTried: attempts.length,
            errorMessage: "Todos os motoboys online foram contactados"
        });
        return;
    }

    logger.log(`ðŸŽ¯ NOVO CICLO - Tentando: ${nextDriver.name} (${nextDriver.distanceToStore?.toFixed(2)}km - MAIS PRÃ“XIMO)`);

    // âœ… CALCULAR ROTA USANDO APENAS COORDENADAS
    let routeInfo = { distance: "Calculando...", estimatedTime: "Calculando..." };

    // âœ… GEOCODIFICAR ENDEREÃ‡O DO CLIENTE PARA COORDENADAS
    let customerCoordinates = null;
    if (deliveryData.customerAddress) {
        customerCoordinates = await geocodeAddress(deliveryData.customerAddress);
    }

    if (nextDriver.storeCoordinates && customerCoordinates) {
        logger.log("ðŸ—ºï¸ Calculando rota com TODAS AS COORDENADAS:");
        logger.log(`   Driver: ${nextDriver.coordinates.latitude}, ${nextDriver.coordinates.longitude}`);
        logger.log(`   Store: ${nextDriver.storeCoordinates.latitude}, ${nextDriver.storeCoordinates.longitude}`);
        logger.log(`   Customer: ${customerCoordinates.latitude}, ${customerCoordinates.longitude}`);

        routeInfo = await calculateRouteInfo(
            nextDriver.coordinates,
            nextDriver.storeCoordinates,
            customerCoordinates
        );
        logger.log(`ðŸ“Š Rota calculada: ${routeInfo.distance} em ${routeInfo.estimatedTime}`);
    } else {
        logger.warn("âš ï¸ NÃ£o foi possÃ­vel obter todas as coordenadas para cÃ¡lculo de rota");
        routeInfo = {
            distance: "Coordenadas incompletas",
            estimatedTime: "N/A",
            breakdown: {
                driverToStore: { distance: "N/A", time: "N/A" },
                storeToCustomer: { distance: "N/A", time: "N/A" }
            }
        };
    }

    // âœ… NOVA TENTATIVA
    const newAttempt = {
        riderId: nextDriver.id,
        driverName: nextDriver.name,
        distanceToStore: nextDriver.distanceToStore || 0,
        status: "sent",
        timestamp: new Date(),
        // âœ… SALVAR COORDENADAS USADAS
        driverCoordinates: nextDriver.coordinates,
        storeCoordinates: nextDriver.storeCoordinates,
        customerCoordinates: customerCoordinates
    };

    const updatedAttempts = [...attempts, newAttempt];

    // âœ… ATUALIZAR PEDIDO
    await db.collection("delivery_requests").doc(requestId).update({
        status: "waiting_driver",
        assignedDriverId: nextDriver.id,
        assignedDriverName: nextDriver.name,
        assignedDriverDistance: nextDriver.distanceToStore || 0,
        attempts: updatedAttempts,
        driverLocationUsed: nextDriver.location,
        driverCoordinatesUsed: nextDriver.coordinates,
        storeCoordinatesUsed: nextDriver.storeCoordinates,
        customerCoordinatesUsed: customerCoordinates,
        lastAttemptAt: new Date(),
        calculatedDistance: routeInfo.distance,
        calculatedTime: routeInfo.estimatedTime,
        routeBreakdown: routeInfo.breakdown
    });

    // âœ… ENVIAR NOTIFICAÃ‡ÃƒO COM COORDENADAS
    const sent = await sendNotification(nextDriver, deliveryData, {
        ...routeInfo,
        customerCoordinates: customerCoordinates
    }, requestId);


    if (!sent) {
        logger.warn(`âš ï¸ Falha ao enviar para ${nextDriver.name}, tentando prÃ³ximo`);
        updatedAttempts[updatedAttempts.length - 1].status = "notification_failed";
        await db.collection("delivery_requests").doc(requestId).update({ attempts: updatedAttempts });
        await tryNotifyDriver(requestId, deliveryData, drivers, updatedAttempts);
        return;
    }

    // âœ… TIMEOUT DE 30 SEGUNDOS
    setTimeout(async () => {
        try {
            const doc = await db.collection("delivery_requests").doc(requestId).get();
            if (!doc.exists) return;

            const currentData = doc.data();
            if (currentData.status === "accepted") {
                logger.log(`âœ… Corrida aceita por ${nextDriver.name}`);
                return;
            }

            if (currentData.assignedDriverId !== nextDriver.id) {
                logger.log(`â„¹ï¸ Driver mudou durante timeout`);
                return;
            }

            logger.log(`â° TIMEOUT ${nextDriver.name}, tentando prÃ³ximo IMEDIATAMENTE`);

            const timeoutAttempts = [...(currentData.attempts || [])];
            const attemptIndex = timeoutAttempts.findIndex(
                a => a.riderId === nextDriver.id && a.status === "sent"
            );

            if (attemptIndex !== -1) {
                timeoutAttempts[attemptIndex].status = "timeout";
                timeoutAttempts[attemptIndex].timeoutAt = new Date();
            }

            await db.collection("delivery_requests").doc(requestId).update({
                attempts: timeoutAttempts,
                lastTimeoutAt: new Date()
            });

            // âœ… TENTAR PRÃ“XIMO IMEDIATAMENTE
            let onlineDrivers = await getOnlineDrivers();
            const sortedDrivers = await sortDriversByProximity(onlineDrivers, currentData.storeAddress);
            await tryNotifyDriver(requestId, currentData, sortedDrivers, timeoutAttempts);

        } catch (error) {
            logger.error(`âŒ Erro no timeout: ${error.message}`);
        }
    }, DRIVER_TIMEOUT_MS);
}

// ===================================================================
// âœ… ENDPOINT PARA RECUSA INSTANTÃ‚NEA
// ===================================================================
export const driverRejectsOrder = https.onRequest(async (req, res) => {
    try {
        // âœ… Extrai dados do corpo de requisiÃ§Ã£o JSON (POST puro)
        const { requestId, riderId } = req.body;

        logger.log(`âŒ RECUSA INSTANTÃ‚NEA HTTP - Driver ${riderId} recusou pedido ${requestId}`);
        logger.log(`ðŸ“¤ Dados recebidos completos:`, req.body);

        // âœ… ValidaÃ§Ã£o robusta
        if (!requestId || !riderId ||
            typeof requestId !== "string" || typeof riderId !== "string" ||
            requestId.trim() === '' || riderId.trim() === '' ||
            requestId === 'null' || riderId === 'null') {

            logger.log(`âŒ Dados invÃ¡lidos recebidos:`);
            logger.log(`   requestId: "${requestId}" (tipo: ${typeof requestId})`);
            logger.log(`   riderId: "${riderId}" (tipo: ${typeof riderId})`);
            return res.status(400).json({
                success: false,
                error: "RequestId e RiderId sÃ£o obrigatÃ³rios",
                received: { requestId, riderId }
            });
        }

        logger.log(`âœ… ValidaÃ§Ã£o passou - processando rejeiÃ§Ã£o...`);

        // âœ… Buscar pedido
        const deliveryRef = db.collection("delivery_requests").doc(requestId);
        const deliverySnap = await deliveryRef.get();

        if (!deliverySnap.exists) {
            logger.log(`âŒ Pedido ${requestId} nÃ£o encontrado`);
            return res.status(404).json({ success: false, error: "Pedido nÃ£o encontrado" });
        }

        const deliveryData = deliverySnap.data();
        logger.log(`ðŸ“‹ Pedido encontrado - status: ${deliveryData.status}, assignedDriver: ${deliveryData.assignedDriverId}`);

        // âœ… Verificar se o driver Ã© realmente o assignado
        if (deliveryData.assignedDriverId !== riderId) {
            logger.warn(`âš ï¸ Driver ${riderId} tentou recusar pedido assignado para ${deliveryData.assignedDriverId}`);
            return res.status(403).json({ success: false, error: "VocÃª nÃ£o Ã© o driver assignado para este pedido" });
        }

        // âœ… Verificar se status permite recusa
        if (deliveryData.status !== "waiting_driver") {
            logger.warn(`âš ï¸ Tentativa de recusar pedido com status ${deliveryData.status}`);
            return res.status(403).json({ success: false, error: `Pedido nÃ£o pode ser recusado (status: ${deliveryData.status})` });
        }

        // âœ… Marcar tentativa atual como rejeitada
        let attempts = [...(deliveryData.attempts || [])];
        const lastAttemptIndex = attempts.findIndex(
            a => a.riderId === riderId && a.status === "sent"
        );

        if (lastAttemptIndex !== -1) {
            attempts[lastAttemptIndex].status = "rejected";
            attempts[lastAttemptIndex].rejectedAt = new Date();
            logger.log(`âœ… Tentativa marcada como rejeitada no Ã­ndice ${lastAttemptIndex}`);
        }

        // âœ… Atualizar status do pedido
        await deliveryRef.update({
            attempts: attempts,
            status: "finding_next_driver",
            lastRejectionAt: new Date(),
            rejectedBy: riderId
        });

        logger.log(`ðŸ”„ Buscando prÃ³ximo driver IMEDIATAMENTE apÃ³s recusa de ${deliveryData.assignedDriverName}`);

        // âœ… Buscar e ordenar drivers disponÃ­veis
        let onlineDrivers = await getOnlineDrivers();
        const sortedDrivers = await sortDriversByProximity(onlineDrivers, deliveryData.storeAddress);

        logger.log(`ðŸ“Š Drivers disponÃ­veis: ${sortedDrivers.length}`);

        // âœ… Tentar prÃ³ximo driver instantaneamente
        await tryNotifyDriver(requestId, deliveryData, sortedDrivers, attempts);

        logger.log(`âœ… Recusa processada INSTANTANEAMENTE - prÃ³ximo driver notificado`);

        return res.json({
            success: true,
            message: "RejeiÃ§Ã£o processada e prÃ³ximo driver notificado instantaneamente",
            nextDriversAvailable: sortedDrivers.length - attempts.length,
            processedAt: new Date().toISOString()
        });

    } catch (error) {
        logger.error(`âŒ Erro na recusa instantÃ¢nea HTTP: ${error.message}`);
        logger.error(`âŒ Stack: ${error.stack}`);
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ===================================================================
// âœ… ENDPOINT PARA ACEITAÃ‡ÃƒO INSTANTÃ‚NEA
// ===================================================================

export const driverAcceptsOrder = https.onRequest(async (req, res) => {
    try {
        // Extrai o corpo do POST (JSON direto, sem wrapper)
        const { requestId, riderId } = req.body;

        logger.log(`✅ ACEITAÇÃO INSTANTÂNEA HTTP - Driver ${riderId} aceitou pedido ${requestId}`);
        logger.log(`📦 Dados recebidos completos:`, req.body);

        // Validação robusta
        if (!requestId || !riderId ||
            typeof requestId !== "string" || typeof riderId !== "string" ||
            requestId.trim() === '' || riderId.trim() === '' ||
            requestId === 'null' || riderId === 'null') {

            logger.log(`❌ Dados inválidos recebidos:`);
            logger.log(`   requestId: "${requestId}" (tipo: ${typeof requestId})`);
            logger.log(`   riderId: "${riderId}" (tipo: ${typeof riderId})`);
            return res.status(400).json({
                success: false,
                error: "RequestId e RiderId são obrigatórios",
                received: { requestId, riderId }
            });
        }

        logger.log(`✅ Validação passou - processando aceitação...`);

        // Buscar pedido
        const deliveryRef = db.collection("delivery_requests").doc(requestId);
        const deliverySnap = await deliveryRef.get();

        if (!deliverySnap.exists) {
            logger.log(`❌ Pedido ${requestId} não encontrado`);
            return res.status(404).json({ success: false, error: "Pedido não encontrado" });
        }

        const deliveryData = deliverySnap.data();
        logger.log(`📃 Pedido encontrado - status: ${deliveryData.status}, assignedDriver: ${deliveryData.assignedDriverId}`);

        // Verificar se o driver é realmente o assignado
        if (deliveryData.assignedDriverId !== riderId) {
            logger.warn(`⚠️ Driver ${riderId} tentou aceitar pedido assignado para ${deliveryData.assignedDriverId}`);
            return res.status(403).json({ success: false, error: "Você não é o driver assignado para este pedido" });
        }

        // Verificar se status permite aceitação
        if (deliveryData.status !== "waiting_driver") {
            logger.warn(`⚠️ Tentativa de aceitar pedido com status ${deliveryData.status}`);
            return res.status(403).json({ success: false, error: `Pedido não pode ser aceito (status: ${deliveryData.status})` });
        }

        // Marcar tentativa atual como aceita
        let attempts = [...(deliveryData.attempts || [])];
        const lastAttemptIndex = attempts.findIndex(
            a => a.riderId === riderId && a.status === "sent"
        );

        if (lastAttemptIndex !== -1) {
            attempts[lastAttemptIndex].status = "accepted";
            attempts[lastAttemptIndex].acceptedAt = new Date();
            logger.log(`✅ Tentativa marcada como aceita no índice ${lastAttemptIndex}`);
        }

        // Atualizar pedido como aceito
        await deliveryRef.update({
            attempts: attempts,
            status: "accepted",
            acceptedAt: new Date(),
            acceptedBy: riderId,
            finalStatus: "accepted"
        });

        logger.log(`✅ Pedido ${requestId} ACEITO INSTANTANEAMENTE por ${deliveryData.assignedDriverName}`);

        return res.json({
            success: true,
            message: "Pedido aceito com sucesso!",
            acceptedAt: new Date().toISOString()
        });

    } catch (error) {
        logger.error(`❌ Erro na aceitação instantânea HTTP: ${error.message}`);
        logger.error(`❌ Stack: ${error.stack}`);
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
});


// ===================================================================
// âœ… FUNÃ‡ÃƒO PRINCIPAL: PROCESSAR NOVO PEDIDO (OBRIGATÃ“RIA!)
// ===================================================================
export const sendDeliveryRequest = onDocumentCreated(
    "delivery_requests/{requestId}",
    async (event) => {
        // âœ… LOG IMEDIATO PARA VERIFICAR SE DISPAROU
        logger.log("ðŸ”¥ TRIGGER DISPARADO! sendDeliveryRequest FUNCIONANDO!");
        console.log("ðŸ”¥ TRIGGER DISPARADO! sendDeliveryRequest FUNCIONANDO!");

        const snapshot = event.data;
        if (!snapshot) {
            logger.error("ðŸš« Nenhum dado encontrado no evento!");
            return;
        }

        const deliveryData = snapshot.data();
        const requestId = event.params.requestId;

        logger.log("ðŸš€ NOVO PEDIDO - Sistema com COORDENADAS + RESPOSTA INSTANTÃ‚NEA:");
        logger.log(`ðŸ“„ Request ID: ${requestId}`);
        logger.log(`ðŸª Restaurante: "${deliveryData.restaurantName}"`);
        logger.log(`ðŸ’° Valor: "${deliveryData.value}"`);
        logger.log(`ðŸ“ EndereÃ§o da loja: "${deliveryData.storeAddress}"`);
        logger.log(`ðŸ  EndereÃ§o do cliente: "${deliveryData.customerAddress}"`);

        // âœ… BUSCAR MOTOBOYS ONLINE
        let onlineDrivers = await getOnlineDrivers();

        if (onlineDrivers.length === 0) {
            logger.warn("âŒ Nenhum motoboy online");
            await db.collection("delivery_requests").doc(requestId).update({
                status: 'no_drivers_available',
                errorMessage: 'Nenhum motoboy online no momento',
                processedAt: new Date()
            });
            return;
        }

        // âœ… ORDENAR POR PROXIMIDADE (MAIS PRÃ“XIMO PRIMEIRO) - USANDO COORDENADAS
        const sortedDrivers = await sortDriversByProximity(onlineDrivers, deliveryData.storeAddress);

        logger.log(`ðŸŽ¯ Iniciando com ${sortedDrivers.length} motoboys - MAIS PRÃ“XIMO PRIMEIRO (COORDENADAS + RESPOSTA INSTANTÃ‚NEA)`);

        // âœ… INICIAR CICLO
        await tryNotifyDriver(requestId, deliveryData, sortedDrivers, []);
    }
);

// ===================================================================
// âœ… TRIGGER ATUALIZADO - APENAS COMO FALLBACK (OBRIGATÃ“RIO!)
// ===================================================================
export const onDriverResponse = onDocumentUpdated(
    "delivery_requests/{requestId}",
    async (event) => {
        const after = event.data.after.data();
        const before = event.data.before.data();
        const requestId = event.params.requestId;

        logger.log("ðŸ”„ TRIGGER onDriverResponse disparado!");

        // âœ… EVITAR TRIGGER DUPLICADO SE JÃ FOI PROCESSADO VIA ENDPOINT
        if (after.status === "finding_next_driver") {
            logger.log(`â„¹ï¸ Status 'finding_next_driver' detectado - jÃ¡ processado via endpoint, ignorando trigger`);
            return;
        }

        // âœ… FALLBACK: PROCESSAR APENAS SE STATUS MUDOU VIA APP (nÃ£o via endpoint)
        if (before.status === "waiting_driver" && after.status === "rejected") {
            logger.log(`âŒ ${after.assignedDriverName} REJEITOU via trigger (fallback)`);

            const attempts = after.attempts || [];
            const updatedAttempts = [...attempts];
            const lastAttemptIndex = updatedAttempts.findIndex(
                a => a.riderId === after.assignedDriverId && a.status === "sent"
            );

            if (lastAttemptIndex !== -1) {
                updatedAttempts[lastAttemptIndex].status = "rejected";
                updatedAttempts[lastAttemptIndex].rejectedAt = new Date();
            }

            await db.collection("delivery_requests").doc(requestId).update({
                attempts: updatedAttempts,
                lastRejectionAt: new Date()
            });

            let onlineDrivers = await getOnlineDrivers();
            const sortedDrivers = await sortDriversByProximity(onlineDrivers, after.storeAddress);

            await tryNotifyDriver(requestId, after, sortedDrivers, updatedAttempts);
        }

        if (before.status === "waiting_driver" && after.status === "accepted") {
            logger.log(`âœ… ${after.assignedDriverName} ACEITOU via trigger`);

            const attempts = after.attempts || [];
            const updatedAttempts = [...attempts];
            const lastAttemptIndex = updatedAttempts.findIndex(
                a => a.riderId === after.assignedDriverId && a.status === "sent"
            );

            if (lastAttemptIndex !== -1) {
                updatedAttempts[lastAttemptIndex].status = "accepted";
                updatedAttempts[lastAttemptIndex].acceptedAt = new Date();
            }

            await db.collection("delivery_requests").doc(requestId).update({
                attempts: updatedAttempts,
                acceptedAt: new Date(),
                finalStatus: "accepted"
            });
        }
    }
);

// ===================================================================
// FUNÃ‡Ã•ES UTILITÃRIAS
// ===================================================================
export const obterProximoIdPedido = https.onCall(async (data, context) => {
    const hoje = new Date();
    const fusoBrasil = new Date(hoje.valueOf() - (3 * 60 * 60 * 1000));
    const dataString = fusoBrasil.toISOString().split("T")[0];
    const docId = `contadores_${dataString}`;

    const contadorRef = db.collection("contadores_pedidos").doc(docId);

    const novoId = await db.runTransaction(async (transaction) => {
        const doc = await transaction.get(contadorRef);
        if (!doc.exists) {
            transaction.set(contadorRef, { proximoId: 2 });
            return 1;
        }
        const proximoId = doc.data().proximoId;
        transaction.update(contadorRef, { proximoId: proximoId + 1 });
        return proximoId;
    });

    const idFormatado = String(novoId).padStart(2, "0");
    return { idDiario: idFormatado };
});

export const checkOnlineDrivers = https.onCall(async (data, context) => {
    try {
        const onlineDrivers = await getOnlineDrivers();

        return {
            success: true,
            count: onlineDrivers.length,
            drivers: onlineDrivers.map(d => ({
                id: d.id,
                name: d.name,
                realLocation: d.location,
                coordinates: d.coordinates,
                hasToken: !!d.token
            }))
        };

    } catch (error) {
        logger.error("Erro ao verificar drivers online:", error);
        return {
            success: false,
            error: error.message
        };
    }
});

export const debugSystemWithRealData = https.onCall(async (data, context) => {
    try {
        const onlineDrivers = await getOnlineDrivers();

        // âœ… TESTE COM COORDENADAS
        let testDistance = null;
        if (onlineDrivers.length > 0) {
            const firstDriver = onlineDrivers[0];
            const testStore = await geocodeAddress("Avenida josue de queiroz 570 - matozinhos sao joao del rei");
            const testCustomer = await geocodeAddress("Rua Santo AndrÃ© - Matozinhos, SÃ£o JoÃ£o del Rei - MG");

            if (testStore && testCustomer) {
                testDistance = await calculateRouteInfo(
                    firstDriver.coordinates,
                    testStore,
                    testCustomer
                );
            }
        }

        return {
            success: true,
            timestamp: new Date().toISOString(),
            system: {
                notificationType: "COORDENADAS + RESPOSTA INSTANTÃ‚NEA",
                calculationMethod: "COORDINATES_ONLY",
                responseMethod: "INSTANT_ENDPOINTS",
                driversOnline: onlineDrivers.length,
                drivers: onlineDrivers.map(d => ({
                    name: d.name,
                    realLocation: d.location,
                    coordinates: d.coordinates
                }))
            },
            testCalculationWithCoordinates: testDistance,
            systemType: "INSTANT_RESPONSE_DELIVERY_SYSTEM"
        };

    } catch (error) {
        logger.error("Erro no debug do sistema:", error);
        return {
            success: false,
            error: error.message
        };
    }
});